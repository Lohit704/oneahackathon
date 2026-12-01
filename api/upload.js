import { readJsonBody, sendJson } from './_http.js';
import { checkApiAuthorization, validateCoordinates, validateMediaUpload } from '../lib/validation.js';
import { getSupabaseAdmin, uploadMediaToStorage } from '../lib/supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  const auth = checkApiAuthorization(req);
  if (!auth.authorized) {
    return sendJson(res, 401, { error: auth.error });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  const fileCheck = validateMediaUpload({
    fileName: body.fileName,
    mimeType: body.mimeType,
    fileSizeBytes: body.fileSizeBytes
  });

  if (!fileCheck.valid) {
    return sendJson(res, 400, { error: 'Media upload validation failed.', details: fileCheck.errors });
  }

  const gpsCheck = validateCoordinates(body.exifLatitude, body.exifLongitude);
  const supabase = getSupabaseAdmin();

  let storageResult = { uploaded: false, reason: 'Supabase not configured; keeping media in local session.' };
  if (supabase && body.dataBase64 && fileCheck.mediaType === 'image') {
    const cleanBase64 = String(body.dataBase64).replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    storageResult = await uploadMediaToStorage({
      fileName: body.fileName,
      buffer,
      mimeType: body.mimeType,
      incidentId: body.incidentId || 'unassigned'
    });

    if (storageResult.uploaded && body.incidentId) {
      await supabase.from('uploaded_media').insert({
        incident_id: body.incidentId,
        media_role: body.mediaRole || 'after',
        media_type: fileCheck.mediaType,
        mime_type: body.mimeType,
        file_name: body.fileName,
        file_size_bytes: body.fileSizeBytes,
        storage_bucket: storageResult.bucket,
        storage_path: storageResult.storagePath,
        exif_gps_found: gpsCheck.valid,
        exif_latitude: gpsCheck.valid ? gpsCheck.latitude : null,
        exif_longitude: gpsCheck.valid ? gpsCheck.longitude : null,
        uav_metadata: body.uavMetadata || {}
      });
    }
  }

  return sendJson(res, 200, {
    accepted: true,
    mediaType: fileCheck.mediaType,
    exifGpsFound: gpsCheck.valid,
    exifCoordinates: gpsCheck.valid ? { latitude: gpsCheck.latitude, longitude: gpsCheck.longitude } : null,
    storage: storageResult
  });
}
