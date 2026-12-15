// Copy of the app's lib/api/venueOwnerRequests.ts, which can't be shared
// because its types come from a React Native component. Keep the two in step.
import { supabase } from "@app/lib/supabase";
import type { Database } from "@app/types/database.types";
import type { VenueFormPayload, VenueFormState } from "./venueForm";

// "Login as Venue Owner" → submit your venue → a superadmin approves (which
// creates the venue, owned by you, and makes you an owner) or rejects (you
// can apply again). See migration 20261207130000_venue_owner_requests.sql.

export type VenueOwnerRequest = Database["public"]["Tables"]["venue_owner_requests"]["Row"];
export type VenueOwnerRequestWithProfile = VenueOwnerRequest & {
  profiles: { full_name: string | null; email: string | null; avatar: string | null } | null;
};

export async function fetchMyLatestVenueOwnerRequest(userId: string): Promise<VenueOwnerRequest | null> {
  const { data, error } = await supabase
    .from("venue_owner_requests")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Role-conflict rule (enforced again by the insert policy): false when this
// account was already a normal player account before applying — the person
// has to delete it from Account Settings and register as a venue owner fresh.
export async function checkVenueOwnerEligible(): Promise<boolean> {
  const { data, error } = await supabase.rpc("venue_owner_eligible");
  if (error) throw new Error(error.message);
  return data === true;
}

function toRow(p: VenueFormPayload) {
  return {
    name: p.name,
    description: p.description,
    address: p.address,
    city: p.city,
    maps_link: p.maps_link,
    latitude: p.latitude,
    longitude: p.longitude,
    start_time: p.start_time,
    end_time: p.end_time,
    contact_phone: p.contact_phone,
    whatsapp_number: p.whatsapp_number,
    rules_and_policies: p.rules_and_policies,
    amenities: p.amenities,
  };
}

export async function submitVenueOwnerRequest(userId: string, payload: VenueFormPayload): Promise<void> {
  const { error } = await supabase.from("venue_owner_requests").insert({ user_id: userId, status: "pending", ...toRow(payload) });
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) throw new Error("You already have a request waiting for approval.");
    throw new Error(error.message);
  }
}

export async function acknowledgeVenueOwnerRejection(requestId: string): Promise<void> {
  const { error } = await supabase.rpc("ack_venue_owner_rejection", { request_id: requestId });
  if (error) throw new Error(error.message);
}

export async function fetchVenueOwnerRequests(status: "pending" | "approved" | "rejected"): Promise<VenueOwnerRequestWithProfile[]> {
  const { data, error } = await supabase
    .from("venue_owner_requests")
    .select("*")
    .eq("status", status)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  // Applicant names/emails in one extra query (no FK embed needed).
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const byId = new Map<string, VenueOwnerRequestWithProfile["profiles"]>();
  if (ids.length > 0) {
    const { data: profs } = await supabase.from("profiles").select("id, full_name, email, avatar").in("id", ids);
    for (const p of profs ?? []) byId.set(p.id, { full_name: p.full_name, email: p.email, avatar: p.avatar });
  }
  return rows.map((r) => ({ ...r, profiles: byId.get(r.user_id) ?? null }));
}

export async function fetchVenueOwnerRequest(requestId: string): Promise<VenueOwnerRequestWithProfile | null> {
  const { data, error } = await supabase.from("venue_owner_requests").select("*").eq("id", requestId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { data: prof } = await supabase.from("profiles").select("full_name, email, avatar").eq("id", data.user_id).maybeSingle();
  return { ...data, profiles: prof ?? null };
}

export async function updateVenueOwnerRequest(requestId: string, payload: VenueFormPayload): Promise<void> {
  const { error } = await supabase
    .from("venue_owner_requests")
    .update({ ...toRow(payload), updated_at: new Date().toISOString() })
    .eq("id", requestId);
  if (error) throw new Error(error.message);
}

export async function approveVenueOwnerRequest(requestId: string): Promise<string> {
  const { data, error } = await supabase.rpc("approve_venue_owner_request", { request_id: requestId });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function rejectVenueOwnerRequest(requestId: string): Promise<void> {
  const { error } = await supabase.rpc("reject_venue_owner_request", { request_id: requestId });
  if (error) throw new Error(error.message);
}

export function requestToForm(r: VenueOwnerRequest): VenueFormState {
  return {
    name: r.name ?? "",
    description: r.description ?? "",
    address: r.address ?? "",
    city: r.city ?? "",
    mapsLink: r.maps_link ?? "",
    startTime: r.start_time?.slice(0, 5) ?? "",
    endTime: r.end_time?.slice(0, 5) ?? "",
    contactPhone: r.contact_phone ?? "",
    whatsappNumber: r.whatsapp_number ?? "",
    rating: "",
    rulesAndPolicies: r.rules_and_policies ?? "",
    amenities: r.amenities ?? [],
    isactive: true,
  };
}
