const { PDFParse } = require('pdf-parse');

export const parsePdf = async (buffer: Buffer): Promise<string> => {
  if (!buffer || buffer.length === 0) {
    throw Object.assign(new Error('The uploaded PDF file is empty.'), {
      code: 'EMPTY_PDF',
      retryable: false,
    });
  }

  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw Object.assign(new Error('The file is not a valid PDF document.'), {
      code: 'INVALID_PDF',
      retryable: false,
    });
  }

  try {
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    const text = typeof result?.text === 'string' ? result.text : '';
    if (!text.trim()) {
      throw Object.assign(
        new Error('No readable text could be extracted from this PDF. It may be a scanned image without selectable text.'),
        {
          code: 'EMPTY_PDF_TEXT',
          retryable: false,
        }
      );
    }
    return text;
  } catch (error: any) {
    if (error?.code) {
      throw error;
    }
    const msg = (error?.message || '').toLowerCase();
    const name = (error?.name || '').toLowerCase();

    if (name.includes('password') || msg.includes('password') || msg.includes('encrypted')) {
      throw Object.assign(
        new Error('This PDF is password-protected. Please upload an unlocked PDF.'),
        {
          code: 'PASSWORD_PROTECTED_PDF',
          retryable: false,
        }
      );
    }

    throw Object.assign(
      new Error('This PDF appears to be corrupted or unreadable. Please export a fresh PDF and try again.'),
      {
        code: 'CORRUPTED_PDF',
        retryable: false,
      }
    );
  }
};
