import React, { useRef } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  ACCEPTED_FILE_INPUT_STRING,
  createAttachmentPreview,
  getFileBadgeLabel,
  isImageAttachment,
  isPdfAttachment,
  type UploadedAttachment,
} from '../lib/fileUpload';

interface FileAttachmentFieldProps {
  id: string;
  label?: string;
  helperText?: string;
  attachment: UploadedAttachment | null;
  onChange: (next: UploadedAttachment | null) => void;
  onError?: (msg: string | null) => void;
  required?: boolean;
}

export function FileAttachmentField({
  id,
  label = 'Attach Document or Photo (Optional)',
  helperText = 'Supports PDF, Word, PowerPoint, Excel, ZIP, and JPG/PNG/WEBP photos up to 20 MB.',
  attachment,
  onChange,
  onError,
  required = false,
}: FileAttachmentFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    onError?.(null);
    try {
      const preview = await createAttachmentPreview(file);
      onChange(preview);
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Unable to attach selected file.'
      );
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function handleRemove() {
    onChange(null);
    onError?.(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-xs font-semibold text-[#202323]">
        {label}
        {required && <span className="ml-0.5 text-red-600">*</span>}
      </label>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={ACCEPTED_FILE_INPUT_STRING}
        onChange={handleFileSelect}
        className="sr-only"
      />

      {!attachment ? (
        <div className="rounded-lg border border-dashed border-[#398FC9]/50 bg-[#F4F5F2]/60 p-4 transition-colors hover:border-[#236A9F] hover:bg-[#F4F5F2]">
          <div className="flex flex-col items-center justify-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#236A9F]/10 text-[#236A9F]">
                <UploadCloud className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#202323]">
                  Select a document or image to upload
                </p>
                <p className="text-[11px] text-slate-600">{helperText}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md border border-[#236A9F]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#236A9F] hover:bg-[#236A9F] hover:text-white transition-colors"
            >
              <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Choose File</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-[#398FC9]/35 bg-[#F4F5F2]/70 p-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              {attachment.isImage ? (
                <div className="h-14 w-16 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-white">
                  <img
                    src={attachment.previewUrl}
                    alt={attachment.file_name}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#236A9F]/20 bg-white text-[#236A9F]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <p className="truncate text-xs font-semibold text-[#202323]">
                  {attachment.file_name}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-sm bg-[#236A9F] px-1.5 py-0.5 font-mono font-bold text-white">
                    {getFileBadgeLabel(attachment.file_name, attachment.file_type)}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {attachment.file_size}
                  </span>
                  <span className="text-[#58A75B] font-semibold">Ready to submit</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#202323] hover:bg-slate-50"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Replace</span>
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface PreviewableAttachment {
  title: string;
  fileUrl: string;
  fileName?: string | null;
  fileType?: string | null;
  fileSize?: string | null;
}

interface AttachmentStripProps {
  title: string;
  fileUrl?: string | null;
  fileName?: string | null;
  fileType?: string | null;
  fileSize?: string | null;
  onPreview: (attachment: PreviewableAttachment) => void;
  compact?: boolean;
}

export function AttachmentStrip({
  title,
  fileUrl,
  fileName,
  fileType,
  fileSize,
  onPreview,
  compact = false,
}: AttachmentStripProps) {
  if (!fileUrl || fileUrl.startsWith('#')) return null;

  const isImg = isImageAttachment(fileType, fileName, fileUrl);
  const badge = getFileBadgeLabel(fileName, fileType);
  const displayName = fileName?.trim() || `${title} Attachment`;

  return (
    <div
      className={`rounded-lg border border-[#398FC9]/25 bg-[#F4F5F2]/80 ${
        compact ? 'p-2.5' : 'p-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {isImg ? (
            <div className="h-10 w-12 shrink-0 overflow-hidden rounded border border-slate-200 bg-white">
              <img
                src={fileUrl}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#236A9F]/20 bg-white text-[#236A9F]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#202323]">
              {displayName}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
              <span className="rounded-sm bg-[#236A9F]/10 px-1.5 py-0.5 font-mono font-bold text-[#236A9F]">
                {badge}
              </span>
              {fileSize && (
                <span className="font-mono tabular-nums">{fileSize}</span>
              )}
              <span className="inline-flex items-center gap-1 text-slate-500">
                {isImg ? (
                  <ImageIcon className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <FileText className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{isImg ? 'Photo' : 'Document'}</span>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onPreview({
              title,
              fileUrl,
              fileName: displayName,
              fileType,
              fileSize,
            })
          }
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md border border-[#236A9F]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#236A9F] hover:bg-[#236A9F] hover:text-white transition-colors"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Preview / Download Attached File</span>
        </button>
      </div>
    </div>
  );
}

interface AttachmentPreviewModalProps {
  attachment: PreviewableAttachment | null;
  onClose: () => void;
}

export function AttachmentPreviewModal({
  attachment,
  onClose,
}: AttachmentPreviewModalProps) {
  if (!attachment) return null;

  const isImg = isImageAttachment(
    attachment.fileType,
    attachment.fileName,
    attachment.fileUrl
  );
  const isPdf = isPdfAttachment(
    attachment.fileType,
    attachment.fileName,
    attachment.fileUrl
  );
  const badge = getFileBadgeLabel(attachment.fileName, attachment.fileType);
  const downloadName = attachment.fileName || 'pasamu-attachment';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="attachment-preview-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#202323]/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-sm bg-[#236A9F] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {badge}
              </span>
              {attachment.fileSize && (
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {attachment.fileSize}
                </span>
              )}
            </div>
            <h3
              id="attachment-preview-title"
              className="mt-1 truncate font-display text-lg font-bold text-[#202323]"
            >
              {attachment.fileName || attachment.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close file preview"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#202323]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {isImg ? (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-[#F4F5F2]">
              <img
                src={attachment.fileUrl}
                alt={attachment.fileName || attachment.title}
                className="mx-auto max-h-[62vh] w-auto object-contain"
              />
            </div>
          ) : isPdf ? (
            <iframe
              src={attachment.fileUrl}
              title={attachment.fileName || attachment.title}
              className="h-[60vh] w-full rounded-lg border border-slate-200 bg-[#F4F5F2]"
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-[#F4F5F2] px-6 py-10 text-center space-y-2">
              <FileText
                className="mx-auto h-10 w-10 text-[#236A9F]"
                aria-hidden="true"
              />
              <p className="font-display text-base font-semibold text-[#202323]">
                {attachment.fileName || attachment.title}
              </p>
              <p className="text-xs text-slate-600">
                {badge} document{attachment.fileSize ? ` · ${attachment.fileSize}` : ''} — download the file to inspect in your local desktop viewer.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            {!attachment.fileUrl.startsWith('data:') && (
              <a
                href={attachment.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#202323] hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open in New Tab</span>
              </a>
            )}
            <a
              href={attachment.fileUrl}
              download={downloadName}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#58A75B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#48904b]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download File</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
