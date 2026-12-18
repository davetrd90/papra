import { Readable } from 'node:stream';
import { describe, expect, test } from 'vitest';
import {
  getFileStreamFromMultipartForm,
  isContentLengthPessimisticallyTooLarge,
} from './file-upload';

describe('file-upload', () => {
  describe('isContentLengthPessimisticallyTooLarge', () => {
    test(`a file upload request is considered pessimistically too large when 
        - a content length header is present
        - a max file size limit is provided
        - the content length is greater than the max file size limit plus an over-estimated overhead due to the multipart form data (boundaries, metadata, etc)`, () => {
      expect(
        isContentLengthPessimisticallyTooLarge({
          contentLength: 1_000,
          maxFileSize: 1_000,
          overhead: 512,
        }),
      ).to.eql(false);

      expect(
        isContentLengthPessimisticallyTooLarge({
          contentLength: undefined,
          maxFileSize: 1_000,
          overhead: 512,
        }),
      ).to.eql(false);

      expect(
        isContentLengthPessimisticallyTooLarge({
          contentLength: 1_000,
          maxFileSize: undefined,
          overhead: 512,
        }),
      ).to.eql(false);

      expect(
        isContentLengthPessimisticallyTooLarge({
          contentLength: undefined,
          maxFileSize: undefined,
          overhead: 512,
        }),
      ).to.eql(false);

      expect(
        isContentLengthPessimisticallyTooLarge({
          contentLength: 1_513,
          maxFileSize: 1_000,
          overhead: 512,
        }),
      ).to.eql(true);
    });
  });

  test('an explicit fileName field keeps spaces and # in the original document name', async () => {
    const boundary = '----papra';
    const originalName = 'ASSIGNED DAVID MARIO LEON HUNG  B# 1510.pdf';
    const body = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="fileName"',
      '',
      originalName,
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="upload.pdf"',
      'Content-Type: application/pdf',
      '',
      '%PDF',
      `--${boundary}--`,
      '',
    ].join('\r\n');

    const { fileName, mimeType, fileStream } = await getFileStreamFromMultipartForm({
      body: Readable.toWeb(Readable.from([body])) as ReadableStream,
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    });

    expect(fileName).to.eql(originalName);
    expect(mimeType).to.eql('application/pdf');
    const chunks: Buffer[] = [];
    for await (const chunk of fileStream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString()).to.eql('%PDF');
  });

  test('a disconnect while the upload body is streaming rejects the parser', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.error(new Error('client disconnected'));
      },
    });

    await expect(
      getFileStreamFromMultipartForm({
        body: stream,
        headers: { 'content-type': 'multipart/form-data; boundary=----papra' },
      }),
    ).rejects.toThrow();
  });
});
