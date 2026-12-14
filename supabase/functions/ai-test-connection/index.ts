/**
 * Edge Function: ai-test-connection
 * Probes Gemini text/image APIs and records result on ai_settings.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

type TestBody = {
  mode?: "text" | "image";
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hasPermission(
  callerClient: ReturnType<typeof createClient>,
  key: string,
): Promise<boolean> {
  const { data, error } = await callerClient.rpc("user_has_permission", {
    p_permission_key: key,
  });
  return Boolean(data) && !error;
}

async function geminiGenerateContent(params: {
  apiBase: string;
  apiKey: string;
  model: string;
  body: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string }> {
  const url =
    `${params.apiBase.replace(/\/$/, "")}/v1beta/models/${params.model}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": params.apiKey,
    },
    body: JSON.stringify(params.body),
  });

  if (res.ok) {
    return { ok: true };
  }

  const payload = await res.json().catch(() => ({}));
  const msg =
    (payload as { error?: { message?: string } })?.error?.message ??
    `Gemini request failed (${res.status})`;
  return { ok: false, error: msg };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SB_ANON_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  const geminiApiKey = Deno.env.get("GEMINI_API_KEY") ?? "";
  const geminiApiBase =
    Deno.env.get("GEMINI_API_BASE_URL") ?? "https://generativelanguage.googleapis.com";
  const geminiImageModelEnv = Deno.env.get("GEMINI_IMAGE_MODEL") ?? "";
  const geminiTextModelEnv = Deno.env.get("GEMINI_TEXT_MODEL") ?? "gemini-flash-latest";

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const { data: callerData, error: callerErr } = await admin.auth.getUser(jwt);
    if (callerErr || !callerData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });

    if (!(await hasPermission(callerClient, "ai.manage_settings"))) {
      return jsonResponse({ error: "Missing permission ai.manage_settings" }, 403);
    }

    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .select("organization_id")
      .eq("id", callerData.user.id)
      .maybeSingle();

    if (profileErr || !profile?.organization_id) {
      return jsonResponse({ error: "Organization not found for user" }, 403);
    }

    const orgId = profile.organization_id as string;

    const { data: settings } = await admin
      .from("ai_settings")
      .select("id, image_model, text_model")
      .eq("organization_id", orgId)
      .maybeSingle();

    const body = (await req.json().catch(() => ({}))) as TestBody;
    const mode = body.mode === "image" ? "image" : "text";

    const configured = Boolean(geminiApiKey);
    if (!configured) {
      const now = new Date().toISOString();
      if (settings?.id) {
        await admin
          .from("ai_settings")
          .update({
            last_connection_ok: false,
            last_connection_at: now,
            last_connection_error: "GEMINI_API_KEY not configured",
            updated_by: callerData.user.id,
          })
          .eq("id", settings.id);
      }

      return jsonResponse({
        ok: false,
        mode,
        model: null,
        configured: false,
      });
    }

    let model =
      mode === "image"
        ? settings?.image_model?.trim() || geminiImageModelEnv
        : settings?.text_model?.trim() || geminiTextModelEnv;

    if (mode === "image" && !model) {
      const now = new Date().toISOString();
      if (settings?.id) {
        await admin
          .from("ai_settings")
          .update({
            last_connection_ok: false,
            last_connection_at: now,
            last_connection_error: "Image model not configured",
            updated_by: callerData.user.id,
          })
          .eq("id", settings.id);
      }

      return jsonResponse({
        ok: false,
        mode,
        model: null,
        configured: true,
        error: "Image model not configured",
      });
    }

    let probe: { ok: boolean; error?: string };

    if (mode === "text") {
      probe = await geminiGenerateContent({
        apiBase: geminiApiBase,
        apiKey: geminiApiKey,
        model,
        body: {
          contents: [
            {
              role: "user",
              parts: [{ text: 'Reply with exactly: OK' }],
            },
          ],
        },
      });
    } else {
      probe = await geminiGenerateContent({
        apiBase: geminiApiBase,
        apiKey: geminiApiKey,
        model,
        body: {
          contents: [
            {
              role: "user",
              parts: [
                {
                  text:
                    "Generate a simple small product photo on a plain white background for connection test.",
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: {
              aspectRatio: "1:1",
            },
          },
        },
      });
    }

    const now = new Date().toISOString();
    if (settings?.id) {
      await admin
        .from("ai_settings")
        .update({
          last_connection_ok: probe.ok,
          last_connection_at: now,
          last_connection_error: probe.ok ? null : (probe.error ?? "Unknown error"),
          updated_by: callerData.user.id,
        })
        .eq("id", settings.id);
    }

    return jsonResponse({
      ok: probe.ok,
      mode,
      model,
      configured: true,
      ...(probe.ok ? {} : { error: probe.error }),
    });
  } catch (e) {
    console.error("ai-test-connection error", e);
    return jsonResponse({ error: (e as Error).message }, 500);
  }
});