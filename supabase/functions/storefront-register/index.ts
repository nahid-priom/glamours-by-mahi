/**
 * Edge Function: storefront-register
 * Creates a Supabase Auth user for a website customer (email confirmed via admin API
 * so we do not globally disable staff email confirmation) then provisions ERP mapping.
 *
 * Body: { username, phone, email, password }
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeBdPhone(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("880") && digits.length >= 13) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("88") && digits.length >= 12 && !digits.startsWith("880")) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  if (!/^01[3-9]\d{8}$/.test(digits)) return null;
  return digits;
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
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const body = (await req.json()) as {
      username?: string;
      phone?: string;
      email?: string;
      password?: string;
    };

    const username = (body.username ?? "").trim();
    const phone = normalizeBdPhone(body.phone ?? "");
    const email = normalizeEmail(body.email ?? "");
    const password = body.password ?? "";

    if (username.length < 2) {
      return jsonResponse({ error: "Username is required" }, 400);
    }
    if (!phone) {
      return jsonResponse({ error: "Valid Bangladesh phone number is required" }, 400);
    }
    if (!email || !email.includes("@")) {
      return jsonResponse({ error: "Valid email is required" }, 400);
    }
    if (password.length < 6) {
      return jsonResponse({ error: "Password must be at least 6 characters" }, 400);
    }

    // Rate limit via RPC helper (service role)
    const { data: allowed, error: rlErr } = await admin.rpc("_storefront_auth_rate_limit", {
      p_bucket: `register:${email}:${phone}`,
      p_max_hits: 8,
      p_window_seconds: 600,
    });
    if (rlErr) {
      console.error("rate limit error", rlErr.message);
    } else if (allowed === false) {
      return jsonResponse({ error: "Too many registration attempts. Please try again later." }, 429);
    }

    // Reject if website identity already mapped
    const { data: phoneHit } = await admin
      .from("customer_auth_accounts")
      .select("auth_user_id")
      .eq("phone_normalized", phone)
      .maybeSingle();
    if (phoneHit) {
      return jsonResponse({ error: "A website account already exists for this phone number" }, 409);
    }
    const { data: emailHit } = await admin
      .from("customer_auth_accounts")
      .select("auth_user_id")
      .eq("email_normalized", email)
      .maybeSingle();
    if (emailHit) {
      return jsonResponse({ error: "A website account already exists for this email address" }, 409);
    }

    // Block staff emails from becoming storefront customers
    const { data: staffProfile } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .is("deleted_at", null)
      .maybeSingle();
    if (staffProfile) {
      return jsonResponse({ error: "This email is reserved for staff access" }, 409);
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        display_name: username,
        phone,
        account_type: "storefront_customer",
      },
      app_metadata: {
        account_type: "storefront_customer",
      },
    });

    if (createErr || !created.user) {
      const msg = createErr?.message ?? "Could not create account";
      // Idempotent-ish: if Auth user already exists, try provision resume when possible
      if (/already/i.test(msg)) {
        return jsonResponse({ error: "An authentication account already exists for this email" }, 409);
      }
      return jsonResponse({ error: msg }, 400);
    }

    const { data: provisioned, error: provErr } = await admin.rpc(
      "provision_storefront_customer_account",
      {
        p_auth_user_id: created.user.id,
        p_display_name: username,
        p_phone: phone,
        p_email: email,
      },
    );

    if (provErr) {
      console.error("provision failed", provErr.message);
      // Leave Auth user for resume; mark incomplete via best-effort update
      await admin.from("customer_auth_accounts").upsert({
        auth_user_id: created.user.id,
        organization_id: (
          await admin.from("organizations").select("id").eq("slug", "glamourous-by-mahi").maybeSingle()
        ).data?.id,
        display_name: username,
        phone_normalized: phone,
        email_normalized: email,
        link_status: "new",
        provisioning_status: "incomplete",
      }, { onConflict: "auth_user_id" });
      return jsonResponse({
        error: "Account created but profile provisioning is incomplete. Please sign in to resume.",
        auth_user_id: created.user.id,
        provisioning_status: "incomplete",
      }, 502);
    }

    return jsonResponse({
      ok: true,
      email,
      phone,
      provision: provisioned,
    });
  } catch (e) {
    console.error(e);
    return jsonResponse({ error: "Registration failed" }, 500);
  }
});
