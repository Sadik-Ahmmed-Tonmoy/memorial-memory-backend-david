import { S3Client, S3ClientConfig, ObjectCannedACL } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import path from "path";
import fs from "fs";
import ApiError from "../errors/ApiErrors";
import config from "../config";
 
const DO_CONFIG = {
  endpoint: config.do_space.endpoints,
  region: config.do_space.bucket,
  credentials: {
    accessKeyId: config.do_space.access_key!,
    secretAccessKey: config.do_space.secret_key!,
  },
  spaceName: config.do_space.bucket,
};
 
const s3Config: S3ClientConfig = {
  endpoint: DO_CONFIG.endpoint,
  region: DO_CONFIG.region,
  credentials: DO_CONFIG.credentials,
  forcePathStyle: true,
};
 
const s3 = new S3Client(s3Config);
const MAX_FILE_SIZE = 400 * 1024 * 1024; // 400MB
 
const uploadToDigitalOcean = async (file: Express.Multer.File): Promise<string> => {
  try {
    if (!file) throw new ApiError(400, "No file provided");
 
    if (file.size > MAX_FILE_SIZE) {
      throw new ApiError(400, `File size exceeds maximum limit of ${MAX_FILE_SIZE / 1024 / 1024}MB`);
    }
 
    const mimeType = file.mimetype || "application/octet-stream";
    const fileExtension = path.extname(file.originalname) || "";
    const fileName = `uploads/${Date.now()}-${Math.random().toString(36).substring(2, 15)}${fileExtension}`;
 
    const uploadParams = {
      Bucket: DO_CONFIG.spaceName,
      Key: fileName,
      Body: fs.createReadStream(file.path), // ⬅️ Read from disk
      ACL: "public-read" as ObjectCannedACL,
      ContentType: mimeType,
    };
 
    const upload = new Upload({ client: s3, params: uploadParams });
    const data = await upload.done();
 
    // Delete temp file after upload
    fs.unlink(file.path, (err) => {
      if (err) console.error("Failed to delete temp file:", err);
    });
 
    const fileUrlRaw = data.Location || `${DO_CONFIG.endpoint}/${DO_CONFIG.spaceName}/${fileName}`;
    return fileUrlRaw.startsWith("http") ? fileUrlRaw : `https://${fileUrlRaw}`;
  } catch (error) {
    console.log(error, "check error");
    throw new ApiError(500, error instanceof Error ? `Failed to upload file: ${error.message}` : "Failed to upload file to DigitalOcean Spaces");
  }
};
 
export default uploadToDigitalOcean;