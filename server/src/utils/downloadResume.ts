export const downloadResume = async (fileUrl: string): Promise<Buffer> => {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(fileUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw Object.assign(new Error('Invalid resume storage URL protocol.'), {
        code: 'INVALID_FILE_URL',
        retryable: false,
      });
    }
  } catch (err: any) {
    if (err?.code === 'INVALID_FILE_URL') throw err;
    throw Object.assign(new Error('Invalid resume storage URL.'), {
      code: 'INVALID_FILE_URL',
      retryable: false,
    });
  }

  try {
    const response = await fetch(parsedUrl.toString());
    if (!response.ok) {
      throw Object.assign(
        new Error(`Storage returned ${response.status} ${response.statusText || 'Error'} while downloading PDF.`),
        {
          code: 'STORAGE_DOWNLOAD_FAILED',
          retryable: response.status >= 500 || response.status === 429,
        }
      );
    }
    const arrayBuffer = await response.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    if (buf.length === 0) {
      throw Object.assign(new Error('Downloaded PDF file is empty.'), {
        code: 'EMPTY_PDF',
        retryable: false,
      });
    }
    return buf;
  } catch (error: any) {
    if (error?.code) {
      throw error;
    }
    const causeCode = error?.cause?.code || '';
    const msg = (error?.message || '').toLowerCase();
    const isUnreachable =
      causeCode === 'ENOTFOUND' ||
      causeCode === 'ECONNREFUSED' ||
      causeCode === 'ETIMEDOUT' ||
      msg.includes('enotfound') ||
      msg.includes('fetch failed');

    throw Object.assign(
      new Error(
        isUnreachable
          ? 'Resume storage is unreachable (DNS or network failure). Please check storage connectivity and try again.'
          : 'Failed to download PDF from storage.'
      ),
      {
        code: isUnreachable ? 'STORAGE_UNREACHABLE' : 'STORAGE_DOWNLOAD_FAILED',
        retryable: true,
      }
    );
  }
};
