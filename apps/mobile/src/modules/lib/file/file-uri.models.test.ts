import { describe, expect, test } from 'vitest';
import {
  buildUploadFileDescriptor,
  fileUriHasUnsafeCharacters,
  toReadableFileUri,
} from './file-uri.models';

const sharedPdf = 'ASSIGNED DAVID MARIO LEON HUNG  B# 1510.pdf';

describe('file-uri', () => {
  test('a hash in a cached file path is encoded so React Native does not treat it as a URI fragment', () => {
    const cached = `file:///data/user/0/app.papra.android.previews/cache/${sharedPdf}`;

    expect(toReadableFileUri(cached)).to.eql(
      'file:///data/user/0/app.papra.android.previews/cache/ASSIGNED%20DAVID%20MARIO%20LEON%20HUNG%20%20B%23%201510.pdf',
    );
    expect(toReadableFileUri(cached).includes('#')).to.eql(false);
    expect(fileUriHasUnsafeCharacters(cached)).to.eql(true);
  });

  test('an absolute path and an already encoded file URI both open the same file', () => {
    const absolute = `/data/cache/${sharedPdf}`;
    const encoded =
      'file:///data/cache/ASSIGNED%20DAVID%20MARIO%20LEON%20HUNG%20%20B%23%201510.pdf';

    expect(toReadableFileUri(absolute)).to.eql(
      'file:///data/cache/ASSIGNED%20DAVID%20MARIO%20LEON%20HUNG%20%20B%23%201510.pdf',
    );
    expect(toReadableFileUri(encoded)).to.eql(encoded);
  });

  test('content URIs and plain file names are left unchanged', () => {
    expect(toReadableFileUri('content://media/external/file/12')).to.eql(
      'content://media/external/file/12',
    );
    expect(toReadableFileUri('file:///data/cache/invoice.pdf')).to.eql(
      'file:///data/cache/invoice.pdf',
    );
    expect(fileUriHasUnsafeCharacters('content://media/external/file/12')).to.eql(false);
    expect(fileUriHasUnsafeCharacters('file:///data/cache/invoice.pdf')).to.eql(false);
  });

  test('the uploaded document keeps its original name, including spaces and #', () => {
    expect(
      buildUploadFileDescriptor({
        uri: `file:///cache/${sharedPdf}`,
        name: sharedPdf,
        type: 'application/pdf',
      }),
    ).to.eql({
      uri: 'file:///cache/ASSIGNED%20DAVID%20MARIO%20LEON%20HUNG%20%20B%23%201510.pdf',
      name: sharedPdf,
      type: 'application/pdf',
    });
  });
});
