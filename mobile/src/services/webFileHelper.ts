interface WebDownloadRuntime {
  URL?: {
    createObjectURL: (blob: Blob) => string;
    revokeObjectURL: (url: string) => void;
  };
  open?: (url: string, target?: string, features?: string) => void;
  document?: {
    createElement: (tag: string) => {
      href: string;
      download: string;
      click: () => void;
    };
    body?: {
      appendChild: (node: unknown) => void;
      removeChild: (node: unknown) => void;
    };
  };
}

/**
 * Open or download a decrypted Blob in a web browser without requiring DOM lib globals at compile time.
 */
export const handleWebBlobAction = (
  blob: Blob,
  options: { download?: boolean; fileName?: string } = {}
): void => {
  const runtime = globalThis as unknown as WebDownloadRuntime;
  if (!runtime.URL?.createObjectURL) {
    throw new Error('Browser URL API is unavailable.');
  }

  const blobUrl = runtime.URL.createObjectURL(blob);
  if (options.download && runtime.document?.createElement && runtime.document.body) {
    const link = runtime.document.createElement('a');
    link.href = blobUrl;
    link.download = options.fileName || 'document';
    runtime.document.body.appendChild(link);
    link.click();
    runtime.document.body.removeChild(link);
    runtime.URL.revokeObjectURL(blobUrl);
    return;
  }

  runtime.open?.(blobUrl, '_blank', 'noopener,noreferrer');
};
