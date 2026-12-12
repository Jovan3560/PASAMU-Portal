import { isSupabaseConfigured, supabase } from './supabase';

export const ACCEPTED_DOCUMENT_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.zip',
] as const;

export const ACCEPTED_IMAGE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
] as const;

export const ACCEPTED_UPLOAD_EXTENSIONS = [
  ...ACCEPTED_DOCUMENT_EXTENSIONS,
  ...ACCEPTED_IMAGE_EXTENSIONS,
] as const;

export const ACCEPTED_FILE_INPUT_STRING = ACCEPTED_UPLOAD_EXTENSIONS.join(',');

export const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export type UploadFolder = 'studio' | 'updates' | 'resources' | 'opportunities';

export interface UploadedAttachment {
  file?: File;
  previewUrl: string;
  file_name: string;
  file_type: string;
  file_size: string;
  isImage: boolean;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(fileName?: string | null): string {
  if (!fileName) return '';
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

export function getFileBadgeLabel(
  fileName?: string | null,
  fileType?: string | null
): string {
  const ext = getFileExtension(fileName).replace('.', '').toUpperCase();
  if (ext) return ext;
  const mime = (fileType ?? '').toLowerCase();
  if (mime.includes('pdf')) return 'PDF';
  if (mime.includes('word') || mime.includes('document')) return 'DOCX';
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PPTX';
  if (mime.includes('spreadsheet') || mime.includes('excel')) return 'XLSX';
  if (mime.includes('zip')) return 'ZIP';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'JPG';
  if (mime.includes('png')) return 'PNG';
  if (mime.includes('webp')) return 'WEBP';
  return 'FILE';
}

export function isImageAttachment(
  fileType?: string | null,
  fileName?: string | null,
  fileUrl?: string | null
): boolean {
  const mime = (fileType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  const ext = getFileExtension(fileName);
  if ((ACCEPTED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return true;
  const urlLower = (fileUrl ?? '').toLowerCase();
  if (urlLower.startsWith('data:image/')) return true;
  return /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(urlLower);
}

export function isPdfAttachment(
  fileType?: string | null,
  fileName?: string | null,
  fileUrl?: string | null
): boolean {
  const mime = (fileType ?? '').toLowerCase();
  if (mime === 'application/pdf') return true;
  if (getFileExtension(fileName) === '.pdf') return true;
  const urlLower = (fileUrl ?? '').toLowerCase();
  if (urlLower.startsWith('data:application/pdf')) return true;
  return /\.pdf(\?.*)?$/i.test(urlLower);
}

export function validateUploadFile(file: File): string | null {
  const ext = getFileExtension(file.name);
  const isAllowedExt = (ACCEPTED_UPLOAD_EXTENSIONS as readonly string[]).includes(ext);
  if (!isAllowedExt) {
    return `Unsupported file format (${ext || 'unknown'}). Allowed formats: PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, ZIP, JPG, JPEG, PNG, and WEBP.`;
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return `File exceeds the 20 MB upload limit (${formatBytes(file.size)}).`;
  }
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function createAttachmentPreview(
  file: File
): Promise<UploadedAttachment> {
  const validationError = validateUploadFile(file);
  if (validationError) {
    throw new Error(validationError);
  }
  const dataUrl = await readFileAsDataUrl(file);
  const fileType =
    file.type ||
    (isImageAttachment(null, file.name, null)
      ? `image/${getFileExtension(file.name).replace('.', '') || 'jpeg'}`
      : 'application/octet-stream');

  return {
    file,
    previewUrl: dataUrl,
    file_name: file.name,
    file_type: fileType,
    file_size: formatBytes(file.size),
    isImage: isImageAttachment(fileType, file.name, dataUrl),
  };
}

export async function uploadPortalFile(
  attachment: UploadedAttachment,
  folder: UploadFolder
): Promise<{
  file_url: string;
  file_name: string;
  file_type: string;
  file_size: string;
  usedLocalFallback: boolean;
}> {
  const safeBaseName = attachment.file_name
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);

  if (supabase && isSupabaseConfigured && attachment.file) {
    try {
      const storagePath = `${folder}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}-${safeBaseName}`;

      const { error: uploadError } = await supabase.storage
        .from('pasamu-uploads')
        .upload(storagePath, attachment.file, {
          cacheControl: '3600',
          upsert: false,
          contentType: attachment.file_type || undefined,
        });

      if (!uploadError) {
        const { data: publicUrlData } = supabase.storage
          .from('pasamu-uploads')
          .getPublicUrl(storagePath);

        if (publicUrlData?.publicUrl) {
          return {
            file_url: publicUrlData.publicUrl,
            file_name: attachment.file_name,
            file_type: attachment.file_type,
            file_size: attachment.file_size,
            usedLocalFallback: false,
          };
        }
      }
    } catch {
      // Automatic fallback to local Data URL below
    }
  }

  return {
    file_url: attachment.previewUrl,
    file_name: attachment.file_name,
    file_type: attachment.file_type,
    file_size: attachment.file_size,
    usedLocalFallback: true,
  };
}

export function safeLocalStorageSet(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
