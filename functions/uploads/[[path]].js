/**
 * Cloudflare Pages Function for /uploads/*
 * Directs upload requests to Supabase Storage cleandoc-files bucket
 */

const SUPABASE_URL = "https://xzhpduhbcbujziblbyhu.supabase.co";
const SUPABASE_BUCKET = "cleandoc-files";

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const filePath = url.pathname.replace(/^\/uploads\//, "");
  const targetUrl = `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}/${filePath}`;

  return Response.redirect(targetUrl, 302);
}
