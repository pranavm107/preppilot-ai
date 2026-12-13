import {
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  where,
  updateDoc,
  setDoc,
  serverTimestamp,
  writeBatch,
  orderBy,
  deleteDoc,
  Timestamp
} from 'firebase/firestore';
import { db } from '../config/firebase.config';
import { API_BASE_URL } from '../config/api';
import type { Interview, InterviewQuestion } from '../types';

export const createInterview = async (
  userId: string,
  data: Omit<Interview, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'startedAt' | 'completedAt' | 'status' | 'completedQuestions' | 'score' | 'currentQuestion' | 'elapsedSeconds'>
): Promise<Interview> => {
  try {
    const interviewsRef = collection(db, 'interviews');
    const newInterviewRef = doc(interviewsRef);
    const interviewId = newInterviewRef.id;

    const newInterview: Interview = {
      ...data,
      id: interviewId,
      userId,
      status: 'Draft',
      completedQuestions: 0,
      score: null,
      currentQuestion: 1,
      elapsedSeconds: 0,
      startedAt: null,
      completedAt: null,
      createdAt: serverTimestamp() as Timestamp,
      updatedAt: serverTimestamp() as Timestamp,
    };

    await writeBatch(db).set(newInterviewRef, newInterview).commit();

    return { ...newInterview, createdAt: Timestamp.now(), updatedAt: Timestamp.now() };
  } catch (error) {
    console.error('Error creating interview:', error);
    throw error;
  }
};

export const getInterview = async (interviewId: string): Promise<Interview | null> => {
  try {
    const docRef = doc(db, 'interviews', interviewId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as Interview;
    }
    return null;
  } catch (error) {
    console.error('Error fetching interview:', error);
    throw error;
  }
};

const resolveTimestampMs = (value: any): number => {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  return 0;
};

export const getInterviewCreatedAtMs = (interview: any): number => {
  return resolveTimestampMs(interview?.createdAt) || resolveTimestampMs(interview?.metadata?.createdAt);
};

export const getUserInterviews = async (userId: string): Promise<Interview[]> => {
  try {
    // Query only by userId so documents with metadata.createdAt (without top-level createdAt)
    // are not silently excluded by Firestore orderBy('createdAt', 'desc').
    const q = query(
      collection(db, 'interviews'),
      where('userId', '==', userId)
    );
    const querySnapshot = await getDocs(q);
    const interviews = querySnapshot.docs.map((docSnap) => {
      const data = docSnap.data() as any;
      return {
        ...data,
        id: data.id || docSnap.id,
        createdAt: data.createdAt ?? data.metadata?.createdAt ?? null,
      } as Interview;
    });

    interviews.sort((a, b) => getInterviewCreatedAtMs(b) - getInterviewCreatedAtMs(a));
    return interviews;
  } catch (error) {
    console.error('Error fetching user interviews:', error);
    throw error;
  }
};

export const updateInterview = async (interviewId: string, data: Partial<Interview>): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      ...data,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error updating interview:', error);
    throw error;
  }
};

export const deleteInterview = async (userId: string, interviewId: string): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    const interviewSnap = await getDoc(interviewRef);

    if (!interviewSnap.exists()) return;
    
    if (interviewSnap.data().userId !== userId) {
      throw new Error("Unauthorized to delete this interview.");
    }

    // Must delete all questions inside the subcollection first
    const questionsRef = collection(db, 'interviews', interviewId, 'questions');
    const qSnap = await getDocs(questionsRef);
    
    const batch = writeBatch(db);
    qSnap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    
    batch.delete(interviewRef);
    
    await batch.commit();
  } catch (error) {
    console.error('Error deleting interview:', error);
    throw error;
  }
};

export const startInterview = async (interviewId: string): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status: 'In Progress',
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error starting interview:', error);
    throw error;
  }
};

export const completeInterview = async (interviewId: string, finalScore: number): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status: 'Completed',
      score: finalScore,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error completing interview:', error);
    throw error;
  }
};

export const cancelInterview = async (interviewId: string): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status: 'Cancelled',
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error cancelling interview:', error);
    throw error;
  }
};

export const updateStatus = async (interviewId: string, status: Interview['status']): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error updating interview status:', error);
    throw error;
  }
};

export const saveQuestion = async (interviewId: string, question: Omit<InterviewQuestion, 'id' | 'createdAt'>): Promise<InterviewQuestion> => {
  try {
    const questionsRef = collection(db, 'interviews', interviewId, 'questions');
    const newQuestionRef = doc(questionsRef);
    const newQuestion: InterviewQuestion = {
      ...question,
      id: newQuestionRef.id,
      createdAt: serverTimestamp() as Timestamp,
    };
    await writeBatch(db).set(newQuestionRef, newQuestion).commit();
    return { ...newQuestion, createdAt: Timestamp.now() };
  } catch (error) {
    console.error('Error saving question:', error);
    throw error;
  }
};

export const saveQuestions = async (interviewId: string, questions: Omit<InterviewQuestion, 'id' | 'createdAt' | 'interviewId'>[]): Promise<InterviewQuestion[]> => {
  try {
    const questionsRef = collection(db, 'interviews', interviewId, 'questions');
    const batch = writeBatch(db);
    
    const savedQuestions: InterviewQuestion[] = [];
    const now = Timestamp.now();
    
    questions.forEach((q) => {
      const newQuestionRef = doc(questionsRef);
      const newQuestion: InterviewQuestion = {
        ...q,
        id: newQuestionRef.id,
        interviewId,
        createdAt: serverTimestamp() as Timestamp,
      };
      batch.set(newQuestionRef, newQuestion);
      savedQuestions.push({ ...newQuestion, createdAt: now });
    });
    
    await batch.commit();
    return savedQuestions;
  } catch (error) {
    console.error('Error saving questions batch:', error);
    throw error;
  }
};

export const getQuestions = async (interviewId: string): Promise<InterviewQuestion[]> => {
  try {
    const q = query(
      collection(db, 'interviews', interviewId, 'questions'),
      orderBy('order', 'asc')
    );
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      return querySnapshot.docs.map(doc => doc.data() as InterviewQuestion);
    }

    // Fallback: Check if questions array exists on the parent interview document
    const interviewRef = doc(db, 'interviews', interviewId);
    const interviewSnap = await getDoc(interviewRef);
    if (interviewSnap.exists()) {
      const data = interviewSnap.data() as Interview;
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        return data.questions as InterviewQuestion[];
      }
    }

    return [];
  } catch (error) {
    console.error('Error fetching questions:', error);
    throw error;
  }
};

export const saveAnswer = async (interviewId: string, questionId: string, answer: string, answerDuration: number): Promise<void> => {
  try {
    const questionRef = doc(db, 'interviews', interviewId, 'questions', questionId);
    const questionSnap = await getDoc(questionRef);

    if (questionSnap.exists()) {
      await updateDoc(questionRef, {
        answer,
        answerDuration,
        status: 'answered'
      });
      return;
    }

    // Fallback: If questions are stored directly in the interview document array (e.g. AI generated interviews)
    const interviewRef = doc(db, 'interviews', interviewId);
    const interviewSnap = await getDoc(interviewRef);

    if (interviewSnap.exists()) {
      const interviewData = interviewSnap.data() as Interview;
      const questions = interviewData.questions || [];
      const qIndex = questions.findIndex((q: any) => q.id === questionId);

      if (qIndex !== -1) {
        const updatedQuestions = [...questions];
        updatedQuestions[qIndex] = {
          ...updatedQuestions[qIndex],
          answer,
          answerDuration,
          status: 'answered'
        };

        await updateDoc(interviewRef, {
          questions: updatedQuestions,
          updatedAt: serverTimestamp()
        });
        return;
      }
    }

    // If neither exists, attempt setDoc on subcollection with merge so we don't throw "No document to update"
    await setDoc(questionRef, {
      id: questionId,
      interviewId,
      answer,
      answerDuration,
      status: 'answered',
      updatedAt: serverTimestamp()
    }, { merge: true });
  } catch (error) {
    console.error('Error saving answer:', error);
    throw error;
  }
};

export const deleteQuestion = async (interviewId: string, questionId: string): Promise<void> => {
  try {
    const questionRef = doc(db, 'interviews', interviewId, 'questions', questionId);
    await deleteDoc(questionRef);
  } catch (error) {
    console.error('Error deleting question:', error);
    throw error;
  }
};

// --- New Session Methods ---

export const loadInterview = getInterview;
export const loadQuestions = getQuestions;

export const updateProgress = async (interviewId: string, currentQuestion: number, elapsedSeconds: number): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      currentQuestion,
      elapsedSeconds,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error updating progress:', error);
    throw error;
  }
};

export const pauseInterview = async (interviewId: string, currentQuestion: number, elapsedSeconds: number): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status: 'Paused',
      currentQuestion,
      elapsedSeconds,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error pausing interview:', error);
    throw error;
  }
};

export const resumeInterview = async (interviewId: string): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status: 'In Progress',
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error resuming interview:', error);
    throw error;
  }
};

export const finishInterview = async (interviewId: string, duration: number, finalScore: number = 0): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      status: 'Completed',
      duration,
      score: finalScore,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error finishing interview:', error);
    throw error;
  }
};

export const uploadInterviewVideo = async (
  blob: Blob,
  interviewId: string,
  token?: string | null
): Promise<{ storagePath: string; signedUrl: string }> => {
  try {
    if (!token) {
      throw new Error('Authentication token is required to upload interview recording.');
    }

    const response = await fetch(
      `${API_BASE_URL}/api/interviews/${encodeURIComponent(interviewId)}/recording-upload`,
      {
        method: 'POST',
        headers: {
          'Content-Type': blob.type || 'video/webm',
          Authorization: `Bearer ${token}`,
        },
        body: blob,
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.storagePath) {
      throw new Error(data?.message || 'Failed to upload interview recording.');
    }

    return {
      storagePath: data.storagePath,
      signedUrl: data.signedUrl,
    };
  } catch (error) {
    console.error('Error uploading video via backend:', error);
    throw error;
  }
};

export const getRecordingPlaybackUrl = async (
  interviewId: string,
  token?: string | null
): Promise<string> => {
  if (!token) {
    throw new Error('Authentication token is required to load recording playback.');
  }

  const response = await fetch(
    `${API_BASE_URL}/api/interviews/${encodeURIComponent(interviewId)}/recording-url`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.signedUrl) {
    throw new Error(data?.message || 'Failed to load recording playback URL.');
  }
  return data.signedUrl;
};

export const saveVideoMetadata = async (
  interviewId: string, 
  metadata: { storagePath?: string; videoUrl?: string; videoSize: number; videoDuration: number }
): Promise<void> => {
  try {
    const interviewRef = doc(db, 'interviews', interviewId);
    await updateDoc(interviewRef, {
      ...metadata,
      recordingCompleted: true,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Error saving video metadata:', error);
    throw error;
  }
};
