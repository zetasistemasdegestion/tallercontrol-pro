import { getAccessToken } from './googleAuth';

export function extractDriveId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const patterns = [
    /\/folders\/([a-zA-Z0-9-_]+)/,
    /\/file\/d\/([a-zA-Z0-9-_]+)/,
    /[?&]id=([a-zA-Z0-9-_]+)/,
  ];
  for (const regex of patterns) {
    const m = trimmed.match(regex);
    if (m?.[1]) return m[1];
  }
  return trimmed;
}

/**
 * Creates a dedicated folder in Google Drive (e.g. "Reportes PDF — Taller X")
 * so Zeta Sistemas can provision a client workshop folder and capture its ID.
 */
export async function createDriveFolder(
  folderName: string
): Promise<{ folderId: string; name: string; webViewLink: string }> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Conectá tu cuenta de Google para crear la carpeta de reportes en Drive.');
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName.trim() || 'Reportes PDF — TallerControl Pro',
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`No se pudo crear la carpeta en Google Drive (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const folderId = data.id as string;
  return {
    folderId,
    name: (data.name as string) || folderName,
    webViewLink: (data.webViewLink as string) || `https://drive.google.com/drive/folders/${folderId}`,
  };
}

/**
 * Verifies that a pasted Drive Folder ID/URL exists, is a real folder,
 * and checks whether the connected Google account has permission to upload PDFs into it.
 */
export async function verifyDriveFolder(
  rawFolderId: string
): Promise<{ folderId: string; name: string; canAddChildren: boolean }> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Conectá tu cuenta de Google para verificar la carpeta de reportes.');
  }
  const folderId = extractDriveId(rawFolderId);
  if (!folderId) {
    throw new Error('Pegá primero el ID o enlace de la Carpeta de Reportes de Google Drive.');
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,capabilities(canAddChildren)&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!res.ok) {
    if (res.status === 404 || res.status === 403) {
      throw new Error(
        'No se pudo acceder a esa carpeta. Verificá que el ID sea correcto y que esté compartida como Editor con esta cuenta de Google.'
      );
    }
    const errText = await res.text();
    throw new Error(`Error al verificar carpeta (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  if (data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('El ID ingresado corresponde a un archivo y no a una carpeta de Google Drive.');
  }

  return {
    folderId: data.id as string,
    name: (data.name as string) || 'Carpeta sin nombre',
    canAddChildren: Boolean(data.capabilities?.canAddChildren ?? true),
  };
}

async function findFileByNameInFolder(
  token: string,
  folderId: string,
  fileName: string
): Promise<string | null> {
  try {
    const query = encodeURIComponent(
      `name = '${fileName.replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed = false`
    );
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const files = data.files || [];
    return files[0]?.id || null;
  } catch {
    return null;
  }
}

/**
 * Uploads or updates a PDF Blob strictly inside the configured workshop folder in Google Drive
 * (overwriting existing files with the same name or ID to prevent duplicates).
 */
export async function uploadPdfToDrive(
  blob: Blob,
  fileName: string,
  rawFolderId?: string,
  existingFileId?: string
): Promise<{ fileId: string; webViewLink: string }> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Conectá tu cuenta de Google para subir el reporte PDF a Google Drive.');
  }

  const folderId = rawFolderId ? extractDriveId(rawFolderId) : '';
  if (!folderId) {
    throw new Error(
      'Configurá el ID de la Carpeta de Reportes en Ajustes (Drive de Zeta Sistemas) antes de subir PDFs.'
    );
  }

  let targetFileId = existingFileId ? extractDriveId(existingFileId) : '';
  if (!targetFileId) {
    const found = await findFileByNameInFolder(token, folderId, fileName);
    if (found) targetFileId = found;
  }

  const metadata: { name: string; mimeType: string; parents?: string[] } = {
    name: fileName,
    mimeType: 'application/pdf',
  };
  if (!targetFileId) {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob, fileName);

  const method = targetFileId ? 'PATCH' : 'POST';
  const url = targetFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(targetFileId)}?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true';

  const uploadRes = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(
      `Error al subir/actualizar PDF en la carpeta (${uploadRes.status}): ${errText.slice(0, 180)}`
    );
  }

  const uploaded = await uploadRes.json();
  const fileId = uploaded.id as string;

  // Set public viewer permission for link sharing
  await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    }
  ).catch(() => {});

  const webViewLink =
    (uploaded.webViewLink as string) || `https://drive.google.com/file/d/${fileId}/view?usp=sharing`;

  return { fileId, webViewLink };
}

/**
 * Fetches an image file from Google Drive via authenticated Drive API media download
 * and compresses it to a clean CORS-safe PNG DataURL usable directly in jsPDF.
 */
export async function fetchDriveImageAsPngDataUrl(
  rawFileIdOrUrl: string,
  maxWidth = 420,
  maxHeight = 180
): Promise<string> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Conectá tu cuenta de Google para importar imágenes desde Google Drive.');
  }
  const fileId = extractDriveId(rawFileIdOrUrl);
  if (!fileId) {
    throw new Error('Ingresá un ID o enlace válido de archivo de Google Drive.');
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    throw new Error(`No se pudo descargar la imagen desde Drive (${res.status}). Verificá el ID y permisos.`);
  }

  const blob = await res.blob();
  return blobToCompressedPng(blob, maxWidth, maxHeight);
}

export function blobToCompressedPng(
  blob: Blob,
  maxWidth = 420,
  maxHeight = 180
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar el lienzo de imagen.'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const pngDataUrl = canvas.toDataURL('image/png', 0.88);
        resolve(pngDataUrl);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('El archivo seleccionado no es una imagen válida.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses an uploaded photograph to medium-quality JPEG (default max 880x660, quality 0.62)
 * sufficient for A4 PDF printing and screen visualization while keeping storage footprint low.
 */
export function compressImageToMediumJpeg(
  blob: Blob,
  maxWidth = 880,
  maxHeight = 660,
  quality = 0.62
): Promise<{ dataUrl: string; blob: Blob }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar el lienzo de imagen.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (outBlob) => {
            if (!outBlob) {
              reject(new Error('No se pudo comprimir la fotografía.'));
              return;
            }
            resolve({ dataUrl, blob: outBlob });
          },
          'image/jpeg',
          quality
        );
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('El archivo seleccionado no es una imagen válida.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Uploads or updates a medium-quality JPEG photograph directly into the configured Admission folder in Google Drive.
 */
export async function uploadImageToDriveFolder(
  blob: Blob,
  fileName: string,
  rawFolderId?: string,
  existingFileId?: string
): Promise<{ fileId: string; webViewLink: string }> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Conectá tu cuenta de Google para subir evidencias fotográficas a Google Drive.');
  }

  const folderId = rawFolderId ? extractDriveId(rawFolderId) : '';
  if (!folderId) {
    throw new Error(
      'Configurá el ID de la Carpeta de Admisión en Ajustes antes de subir fotografías a Google Drive.'
    );
  }

  let targetFileId = existingFileId ? extractDriveId(existingFileId) : '';
  if (!targetFileId) {
    const found = await findFileByNameInFolder(token, folderId, fileName);
    if (found) targetFileId = found;
  }

  const metadata: { name: string; mimeType: string; parents?: string[] } = {
    name: fileName,
    mimeType: 'image/jpeg',
  };
  if (!targetFileId) {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob, fileName);

  const method = targetFileId ? 'PATCH' : 'POST';
  const url = targetFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(targetFileId)}?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true';

  const uploadRes = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(
      `Error al subir/actualizar imagen en la carpeta (${uploadRes.status}): ${errText.slice(0, 180)}`
    );
  }

  const uploaded = await uploadRes.json();
  const fileId = uploaded.id as string;
  const webViewLink =
    (uploaded.webViewLink as string) || `https://drive.google.com/file/d/${fileId}/view?usp=sharing`;

  return { fileId, webViewLink };
}
