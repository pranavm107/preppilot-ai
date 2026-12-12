import { doc, updateDoc, serverTimestamp, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase.config';
import { downloadResume } from '../utils/downloadResume';
import { parsePdf } from './pdfParserService';
import { normalizeResumeText } from './resumeNormalizerService';
import { validateStructuredResume } from './structuredResumeValidator';
import { PROMPT_VERSION } from './ai/promptBuilder';
import { analyzeStructuredResume } from './ai/resumeAnalysisService';
import crypto from 'crypto';
import { achievementRuleEngine } from './achievementRuleEngine';
import { AchievementEventType } from '../types/achievement';

export interface ProcessResumeResult {
  success: boolean;
  aiSuccess: boolean;
  duplicate?: boolean;
  message?: string;
  aiError?: any;
}

export interface ProcessResumeOptions {
  force?: boolean;
  expectedUserId?: string;
}

export const processResume = async (
  resumeId: string,
  fileUrl: string,
  options?: ProcessResumeOptions
): Promise<ProcessResumeResult> => {
  const resumeRef = doc(db, 'resumes', resumeId);
  const startTime = performance.now();
  let currentPhase = 'PROCESSING';
  let aiSuccess = true;
  let aiErrorObj = null;

  const existingSnap = await getDoc(resumeRef);
  if (!existingSnap.exists()) {
    throw {
      success: false,
      code: 'NOT_FOUND',
      phase: 'VALIDATION',
      message: 'Resume record not found.',
      retryable: false,
    };
  }

  const existingData = existingSnap.data();
  if (options?.expectedUserId && existingData?.userId !== options.expectedUserId) {
    throw {
      success: false,
      code: 'FORBIDDEN',
      phase: 'AUTHORIZATION',
      message: 'Unauthorized access to resume.',
      retryable: false,
    };
  }

  const currentState = existingData?.status?.state;
  if (!options?.force) {
    if (currentState === 'PROCESSING' || currentState === 'AI_ANALYZING') {
      return {
        success: true,
        aiSuccess: false,
        duplicate: true,
        message: 'Resume is already being processed.',
      };
    }
    if (currentState === 'AI_COMPLETED' && existingData?.analysis?.aiAnalysis) {
      return {
        success: true,
        aiSuccess: true,
        duplicate: true,
        message: 'Resume has already been analyzed.',
      };
    }
  }

  try {
    // 1. Update status to PROCESSING
    await updateDoc(resumeRef, {
      'status.state': 'PROCESSING',
      'status.processingStartedAt': serverTimestamp()
    });

    // 2. Download PDF
    const downloadStart = performance.now();
    const pdfBuffer = await downloadResume(fileUrl);
    const downloadMs = Math.round(performance.now() - downloadStart);

    // 3. Extract text
    currentPhase = 'PARSING';
    const parseStart = performance.now();
    const parsedText = await parsePdf(pdfBuffer);
    const parseMs = Math.round(performance.now() - parseStart);

    if (!parsedText || parsedText.trim().length === 0) {
      throw new Error("Extracted text is empty or PDF could not be parsed.");
    }

    const textHash = crypto.createHash('sha256').update(parsedText).digest('hex');

    // 4. Update Firestore to PARSED
    await updateDoc(resumeRef, {
      'metadata.hash': textHash,
      'analysis.parsedText': parsedText,
      'status.state': 'PARSED',
      'status.processedAt': serverTimestamp()
    });

    // 5. Update state to NORMALIZING
    currentPhase = 'NORMALIZING';
    await updateDoc(resumeRef, {
      'status.state': 'NORMALIZING'
    });

    // 6. Run normalization
    // 6. Run normalization & structuring
    const { normalizedText, normalizationStats, entities, sections, language, structuredResume, timings } = normalizeResumeText(parsedText);
    
    // 7. Validate Data Quality
    const startValidation = performance.now();
    validateStructuredResume(structuredResume);
    const validationMs = Math.round(performance.now() - startValidation);

    const totalMs = Math.round(performance.now() - startTime);

    // 8. Update Firestore to STRUCTURED
    currentPhase = 'STRUCTURING';
    await updateDoc(resumeRef, {
      'analysis.normalizedText': normalizedText,
      'analysis.sections': sections,
      'analysis.entities': entities,
      'analysis.language': language,
      'analysis.structuredResume': structuredResume,
      'analysis.normalizationStats': normalizationStats,
      'analysis.processingMetrics': {
        downloadMs,
        parseMs,
        normalizeMs: Math.round(timings.normalizeMs),
        entityExtractionMs: Math.round(timings.entityExtractionMs),
        sectionDetectionMs: Math.round(timings.sectionDetectionMs),
        structureMs: Math.round(timings.structureMs),
        validationMs,
        totalMs
      },
      'status.state': 'STRUCTURED'
    });

    // 8. Run AI Analysis
    currentPhase = 'ANALYZING';
    await updateDoc(resumeRef, {
      'status.state': 'AI_ANALYZING'
    });

    const analyzeStart = performance.now();
    
    try {
      let aiAnalysis;
      
      const resumeDocSnap = await getDoc(resumeRef);
      const resumeUserId = resumeDocSnap.exists() ? resumeDocSnap.data()?.userId : undefined;

      // Check cache with user isolation
      const resumesCol = collection(db, 'resumes');
      const queryConstraints = [
        where('metadata.hash', '==', textHash),
        where('status.state', '==', 'AI_COMPLETED')
      ];
      if (resumeUserId) {
        queryConstraints.push(where('userId', '==', resumeUserId));
      }
      const q = query(resumesCol, ...queryConstraints);
      const querySnapshot = await getDocs(q);
      
      const cachedDoc = !querySnapshot.empty ? querySnapshot.docs[0].data() : null;
      const cachedAnalysis = cachedDoc?.analysis?.aiAnalysis;

      if (cachedAnalysis && cachedAnalysis.promptVersion === PROMPT_VERSION) {
        console.log(`[AI Cache Hit] Reusing AI analysis for hash ${textHash} (user: ${resumeUserId || 'unknown'})`);
        aiAnalysis = cachedAnalysis;
      } else {
        console.log(`[AI Cache Miss] Calling AI Gateway for hash ${textHash}`);
        aiAnalysis = await analyzeStructuredResume(structuredResume, resumeUserId);
      }
      
      const analyzeMs = Math.round(performance.now() - analyzeStart);
      const finalTotalMs = Math.round(performance.now() - startTime);

      // 9. Update Firestore to AI_COMPLETED and clear any prior error
      console.log(`[AI Analysis Completed] Successfully analyzed resume ${resumeId}`);
      await updateDoc(resumeRef, {
        'analysis.aiAnalysis': aiAnalysis,
        'analysis.processingMetrics.analyzeMs': analyzeMs,
        'analysis.processingMetrics.totalMs': finalTotalMs,
        'status.state': 'AI_COMPLETED',
        'status.error': null,
        'status.lastAnalysisAt': serverTimestamp()
      });

      // 10. Trigger Achievements (fire and forget)
      Promise.resolve().then(async () => {
        const snap = await getDoc(resumeRef);
        if (snap.exists()) {
          const userId = snap.data().userId;
          if (userId) {
            achievementRuleEngine.evaluateAchievementEvent(userId, {
              type: AchievementEventType.RESUME_ADDED,
              userId,
              sourceId: resumeId
            }).catch(console.error);

            if (aiAnalysis?.atsScore) {
              achievementRuleEngine.evaluateAchievementEvent(userId, {
                type: AchievementEventType.RESUME_ATS_SCORED,
                userId,
                sourceId: resumeId,
                score: aiAnalysis.atsScore
              }).catch(console.error);
            }
          }
        }
      }).catch(console.error);

    } catch (aiError: any) {
      console.error(`[Groq Request Failed] Failed to analyze resume ${resumeId}:`, aiError.message);
      
      // Extract specific AI error code if available, otherwise generic
      const errorCode = aiError.code || 'AI_ANALYSIS_ERROR';
      aiSuccess = false;
      aiErrorObj = {
        code: errorCode,
        message: aiError.message || 'Failed to generate AI analysis.',
        retryable: aiError.retryable !== false
      };
      
      await updateDoc(resumeRef, {
        'status.state': 'AI_ANALYSIS_FAILED',
        'status.lastAnalysisAt': serverTimestamp(),
        'status.error': {
          phase: 'ANALYZING',
          code: errorCode,
          message: aiError.message || 'Failed to generate AI analysis.',
          timestamp: serverTimestamp()
        }
      });
      // Do NOT throw error; the deterministic resume processing was successful.
    }

    return { success: true, aiSuccess, aiError: aiErrorObj };

  } catch (error: any) {
    console.error(`Failed to process resume ${resumeId} at phase ${currentPhase}:`, error);
    // 10. Update to FAILED on unrecoverable deterministic error
    try {
      await updateDoc(resumeRef, {
        'status.state': 'FAILED',
        'status.processedAt': serverTimestamp(),
        'status.error': {
          phase: currentPhase,
          message: error.message || 'Unknown error occurred',
          timestamp: serverTimestamp()
        }
      });
    } catch (updateErr) {
      console.error(`Failed to update status to FAILED for resume ${resumeId}:`, updateErr);
    }
    
    // Create structured error
    throw {
      success: false,
      code: error.code || 'DETERMINISTIC_PROCESSING_ERROR',
      phase: currentPhase,
      message: error.message || 'Failed to parse resume.',
      retryable: Boolean(error.retryable)
    };
  }
};
