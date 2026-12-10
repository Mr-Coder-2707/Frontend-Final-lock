import { apiUrl, responseError } from "./api";

export type UploadFileStatus = {
  file_id: string;
  batch_id: string;
  filename: string;
  status: "pending" | "uploading" | "processing" | "completed" | "failed";
  progress: number;
  document_id?: string | null;
  job_id?: string | null;
  error?: string | null;
};

export type UploadBatchStatus = {
  batch_id: string;
  status: "processing" | "completed" | "failed";
  total_files: number;
  completed_files: number;
  failed_files: number;
  files: UploadFileStatus[];
};

export function uploadFile(
  file: File,
  batchId: string,
  accessToken: string,
  onProgress: (progress: number) => void,
): Promise<{ file_id: string; filename: string; status: string }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", apiUrl("v1/uploads"));
    request.setRequestHeader("X-Upload-Batch-ID", batchId);
    request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Upload request failed."));
    request.onload = async () => {
      if (request.status < 200 || request.status >= 300) {
        reject(await responseError(new Response(request.responseText, { status: request.status }), "Upload failed."));
        return;
      }
      const payload = JSON.parse(request.responseText) as { files: Array<{ file_id: string; filename: string; status: string }> };
      resolve(payload.files[0]);
    };
    const body = new FormData();
    body.append("files", file);
    request.send(body);
  });
}

export async function getBatchStatus(
  batchId: string,
  accessToken: string,
): Promise<UploadBatchStatus> {
  const response = await fetch(apiUrl(`v1/uploads/batches/${batchId}`), {
    cache: "no-store",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw await responseError(response, "Could not load upload status.");
  return (await response.json()) as UploadBatchStatus;
}

export async function retryUpload(
  fileId: string,
  accessToken: string,
): Promise<UploadFileStatus> {
  const response = await fetch(apiUrl(`v1/uploads/${fileId}/retry`), {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw await responseError(response, "Could not retry upload.");
  return (await response.json()) as UploadFileStatus;
}
