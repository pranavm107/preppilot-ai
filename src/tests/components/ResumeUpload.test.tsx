// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ResumeUpload } from '../../components/resume/ResumeUpload';

describe('ResumeUpload - Validation & Storage Error Handling', () => {
  const mockUpload = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  const getFileInput = (container: HTMLElement) =>
    container.querySelector('input[type="file"]') as HTMLInputElement;

  it('rejects invalid file types', async () => {
    const { container } = render(<ResumeUpload onUpload={mockUpload} isUploading={false} />);
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    fireEvent.change(getFileInput(container), { target: { files: [file] } });

    expect(await screen.findByText(/Only PDF files are allowed/i)).toBeInTheDocument();
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects empty PDF files', async () => {
    const { container } = render(<ResumeUpload onUpload={mockUpload} isUploading={false} />);
    const file = new File([], 'empty.pdf', { type: 'application/pdf' });

    fireEvent.change(getFileInput(container), { target: { files: [file] } });

    expect(await screen.findByText(/The selected PDF file is empty/i)).toBeInTheDocument();
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects oversized PDF files (> 5MB)', async () => {
    const { container } = render(<ResumeUpload onUpload={mockUpload} isUploading={false} />);
    const big = new File([new Uint8Array(6 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' });

    fireEvent.change(getFileInput(container), { target: { files: [big] } });

    expect(await screen.findByText(/exceeds the maximum size of 5MB/i)).toBeInTheDocument();
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('shows clear message when Supabase storage is unreachable (ERR_NAME_NOT_RESOLVED)', async () => {
    mockUpload.mockRejectedValueOnce(new Error('Failed to fetch: ERR_NAME_NOT_RESOLVED'));
    const { container } = render(<ResumeUpload onUpload={mockUpload} isUploading={false} />);
    const pdf = new File(['%PDF-1.4 valid content'], 'resume.pdf', { type: 'application/pdf' });

    fireEvent.change(getFileInput(container), { target: { files: [pdf] } });

    await waitFor(() => {
      expect(screen.getByText(/Resume storage is temporarily unreachable/i)).toBeInTheDocument();
    });
  });

  it('uploads valid PDF file successfully', async () => {
    const { container } = render(<ResumeUpload onUpload={mockUpload} isUploading={false} />);
    const pdf = new File(['%PDF-1.4 valid content'], 'resume.pdf', { type: 'application/pdf' });

    fireEvent.change(getFileInput(container), { target: { files: [pdf] } });

    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalledWith(pdf);
    });
  });
});

