import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { AppError } from "../errors.ts";

export type ObjectProvider = "r2" | "s3";
export function checkedKey(key: string) {
  if (!/^[a-z]+\/[a-f0-9]+(?:\.(?:jpg|png|webp)|-(?:thumb|card|detail)\.webp)$/.test(key))
    throw new AppError(400, "invalid_media", "Invalid image reference.");
  return key;
}
function options(provider: ObjectProvider) {
  const prefix = provider === "r2" ? "R2" : "S3";
  return {
    endpoint:
      process.env[`${prefix}_ENDPOINT`] ||
      (provider === "r2" && process.env.R2_ACCOUNT_ID
        ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
        : ""),
    bucket: process.env[`${prefix}_BUCKET`] ?? "",
    region: provider === "r2" ? "auto" : (process.env.S3_REGION ?? "auto"),
    access: process.env[`${prefix}_ACCESS_KEY_ID`] ?? "",
    secret: process.env[`${prefix}_SECRET_ACCESS_KEY`] ?? "",
  };
}
export function objectStorageReady(provider: ObjectProvider) {
  const o = options(provider);
  return !!(o.endpoint && o.bucket && o.access && o.secret);
}
function storage(provider: ObjectProvider) {
  const o = options(provider);
  if (!objectStorageReady(provider))
    throw new AppError(503, "not_configured", "Object storage configuration is incomplete.");
  return {
    bucket: o.bucket,
    client: new S3Client({
      region: o.region,
      endpoint: o.endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId: o.access, secretAccessKey: o.secret },
      maxAttempts: 1,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    }),
  };
}
export async function signedUpload(key: string, mime: string, size: number, seconds: number) {
  const { client, bucket } = storage("r2");
  try {
    return await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: checkedKey(key),
        ContentType: mime,
        ContentLength: size,
      }),
      { expiresIn: seconds, signableHeaders: new Set(["content-type", "content-length"]) },
    );
  } finally {
    client.destroy();
  }
}
export async function signedDownload(key: string, provider: ObjectProvider, seconds: number) {
  const { client, bucket } = storage(provider);
  try {
    return await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: checkedKey(key) }),
      { expiresIn: seconds },
    );
  } finally {
    client.destroy();
  }
}
export async function putObject(
  key: string,
  bytes: Buffer,
  mime: string,
  provider: ObjectProvider,
) {
  const { client, bucket } = storage(provider);
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: checkedKey(key),
        Body: bytes,
        ContentType: mime,
        CacheControl: "private,max-age=300",
      }),
      { abortSignal: AbortSignal.timeout(20000) },
    );
  } catch {
    throw new AppError(502, "storage_failed", "Image storage is temporarily unavailable.");
  } finally {
    client.destroy();
  }
}
export async function readObject(key: string, provider: ObjectProvider, expectedSize?: number) {
  const { client, bucket } = storage(provider);
  try {
    const head = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: checkedKey(key) }),
      { abortSignal: AbortSignal.timeout(10000) },
    );
    if (!head.ETag) throw new Error("Missing object version");
    if (
      !head.ContentLength ||
      head.ContentLength > 5_000_000 ||
      (expectedSize !== undefined && head.ContentLength !== expectedSize)
    )
      throw new AppError(
        400,
        "invalid_upload",
        "The uploaded image size does not match. Please upload it again.",
      );
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key, IfMatch: head.ETag }),
      { abortSignal: AbortSignal.timeout(20000) },
    );
    if (!object.Body) throw new Error("Missing body");
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of object.Body as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > 5_000_000 || size > head.ContentLength) {
        (object.Body as { destroy?: () => void }).destroy?.();
        throw new AppError(413, "file_too_large", "Choose an image smaller than 5 MB.");
      }
      chunks.push(Buffer.from(chunk));
    }
    if (size !== head.ContentLength) throw new Error("Incomplete image");
    return Buffer.concat(chunks);
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(
      502,
      "storage_failed",
      "The uploaded image is not available. Please try again.",
    );
  } finally {
    client.destroy();
  }
}
export async function deleteObject(key: string, provider: ObjectProvider) {
  const { client, bucket } = storage(provider);
  try {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: checkedKey(key) }), {
      abortSignal: AbortSignal.timeout(10000),
    });
  } finally {
    client.destroy();
  }
}
