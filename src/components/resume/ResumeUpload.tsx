import React, { useCallback, useState, useEffect } from 'react';
import { UploadCloud, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ResumeUploadProps {
  onUpload: (file: File) => Promise<void>;
  isUploading: boolean;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export const ResumeUpload: React.FC<ResumeUploadProps> = ({ onUpload, isUploading }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'extracting' | 'cleaning' | 'structuring' | 'analyzing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let timeout1: ReturnType<typeof setTimeout>;
    let timeout2: ReturnType<typeof setTimeout>;
    let timeout3: ReturnType<typeof setTimeout>;
    let timeout4: ReturnType<typeof setTimeout>;

    if (isUploading && status === 'uploading') {
      timeout1 = setTimeout(() => {
        setStatus('extracting');
        timeout2 = setTimeout(() => {
           setStatus('cleaning');
           timeout3 = setTimeout(() => {
             setStatus('structuring');
             timeout4 = setTimeout(() => {
               setStatus('analyzing');
             }, 1000);
           }, 1000);
        }, 1000);
      }, 1000);
    } else if (!isUploading && status !== 'idle' && status !== 'error') {
      setStatus('success');
      setTimeout(() => {
        setStatus('idle');
      }, 3000);
    }
    return () => {
      clearTimeout(timeout1);
      clearTimeout(timeout2);
      clearTimeout(timeout3);
      clearTimeout(timeout4);
    };
  }, [isUploading, status]);

  const validateAndUpload = useCallback(async (file: File) => {
    if (isUploading) return;
    setErrorMessage('');
    const isPdfMimeOrExt =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdfMimeOrExt) {
      setStatus('error');
      setErrorMessage("Only PDF files are allowed.");
      setTimeout(() => setStatus('idle'), 4000);
      return;
    }

    if (file.size === 0) {
      setStatus('error');
      setErrorMessage("The selected PDF file is empty.");
      setTimeout(() => setStatus('idle'), 4000);
      return;
    }
    
    if (file.size > MAX_FILE_SIZE) {
      setStatus('error');
      setErrorMessage("File exceeds the maximum size of 5MB.");
      setTimeout(() => setStatus('idle'), 4000);
      return;
    }

    // Verify PDF magic bytes (%PDF-) when Blob.slice().text() is available in browser
    if (typeof file.slice === 'function') {
      try {
        const slice = file.slice(0, 5);
        if (typeof slice.text === 'function') {
          const header = await slice.text();
          if (header && header !== '%PDF-') {
            setStatus('error');
            setErrorMessage("The selected file does not appear to be a valid PDF.");
            setTimeout(() => setStatus('idle'), 4000);
            return;
          }
        }
      } catch {
        // Ignore slice read errors in non-standard environments
      }
    }

    try {
      setStatus('uploading');
      await onUpload(file);
    } catch (err: any) {
      setStatus('error');
      const raw = err?.message || (typeof err === 'string' ? err : '');
      if (
        raw.includes('fetch') ||
        raw.includes('storage') ||
        raw.includes('network') ||
        raw.includes('StorageUnknownError') ||
        raw.includes('ERR_NAME_NOT_RESOLVED')
      ) {
        setErrorMessage("Resume storage is temporarily unreachable. You can continue by selecting an existing resume or pasting text in Smart Interview Setup.");
      } else {
        setErrorMessage(raw || "Upload failed. Please try again.");
      }
      setTimeout(() => setStatus('idle'), 6000);
    }
  }, [onUpload, isUploading]);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragging(true);
    } else if (e.type === 'dragleave') {
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    if (isUploading) return;
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndUpload(e.dataTransfer.files[0]);
    }
  }, [isUploading, validateAndUpload]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (isUploading) return;
    
    if (e.target.files && e.target.files[0]) {
      validateAndUpload(e.target.files[0]);
    }
    e.target.value = '';
  }, [isUploading, validateAndUpload]);

  return (
    <div className="w-full">
      <div 
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`relative group flex flex-col items-center justify-center w-full h-36 sm:h-40 border-2 border-dashed rounded-xl transition-all duration-300 ${
          isDragging
            ? 'border-blue-500 bg-blue-50/50'
            : status === 'error'
            ? 'border-rose-400 bg-rose-50/50'
            : status === 'success'
            ? 'border-emerald-400 bg-emerald-50/50'
            : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50/50'
        } ${isUploading ? 'opacity-70 pointer-events-none' : ''}`}
      >
        <input 
          type="file" 
          accept=".pdf" 
          onChange={handleChange}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          disabled={isUploading || status === 'success'}
        />
        
        <div className="flex flex-col items-center justify-center py-3 text-center px-4">
          <AnimatePresence mode="wait">
            {(status !== 'idle' && status !== 'error' && status !== 'success') ? (
              <motion.div
                key="uploading"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex flex-col items-center"
              >
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                <p className="mt-2 text-xs sm:text-sm font-medium text-blue-600">
                  {status === 'analyzing' ? 'AI Analysis...' :
                   status === 'structuring' ? 'Building Resume Profile...' :
                   status === 'cleaning' ? 'Cleaning Resume...' : 
                   status === 'extracting' ? 'Extracting PDF...' : 'Uploading...'}
                </p>
              </motion.div>
            ) : status === 'success' ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex flex-col items-center"
              >
                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                <p className="mt-1.5 text-xs sm:text-sm font-medium text-emerald-600">Completed</p>
              </motion.div>
            ) : status === 'error' ? (
               <motion.div
                key="error"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex flex-col items-center"
              >
                <XCircle className="w-7 h-7 text-rose-500" />
                <p className="mt-1.5 text-xs sm:text-sm font-medium text-rose-600">Upload Failed</p>
                <p className="text-[11px] text-rose-500 mt-0.5">{errorMessage}</p>
              </motion.div>
            ) : (
              <motion.div
                key="idle"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="text-slate-400 group-hover:text-blue-600 transition-colors flex flex-col items-center"
              >
                <UploadCloud className="w-8 h-8" />
                <p className="mb-1 mt-2 text-xs sm:text-sm text-slate-800 font-medium">
                  <span className="font-semibold text-blue-600">Click to upload</span> or drag and drop
                </p>
                <p className="text-[11px] text-slate-400">
                  PDF documents only (Max 5MB)
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
