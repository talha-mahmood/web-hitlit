import { capitalizeFirstLetter, isValidName, NAME_REQUIREMENT_HINT } from "@app/lib/nameValidation";
import { extractCoordsFromGoogleMapsLink } from "@app/lib/googleMapsLink";
import { Alert } from "@/lib/alert";

// The app's VenueFormFields logic: one form behind Edit Venue, the
// superadmin's Create Venue and a venue owner's sign-up request.
export type VenueFormState = {
  name: string;
  description: string;
  address: string;
  city: string;
  mapsLink: string;
  startTime: string;
  endTime: string;
  contactPhone: string;
  whatsappNumber: string;
  rating: string;
  rulesAndPolicies: string;
  amenities: string[];
  isactive: boolean;
};

export function emptyVenueForm(): VenueFormState {
  return {
    name: "",
    description: "",
    address: "",
    city: "",
    mapsLink: "",
    startTime: "06:00",
    endTime: "23:00",
    contactPhone: "",
    whatsappNumber: "",
    rating: "",
    rulesAndPolicies: "",
    amenities: [],
    isactive: true,
  };
}

export type VenueFormPayload = {
  name: string;
  description: string | null;
  address: string | null;
  city: string | null;
  maps_link: string | null;
  latitude: number | null;
  longitude: number | null;
  start_time: string | null;
  end_time: string | null;
  contact_phone: string | null;
  whatsapp_number: string | null;
  rating: number;
  rules_and_policies: string | null;
  amenities: string[];
  isactive: boolean;
};

// Address/City are plain text; the Google Maps link has its own field.
function looksLikeLink(value: string): boolean {
  return /https?:\/\/|www\.|\.(com|net|org|gl|co|io|ly|me|app|pk)\b/i.test(value);
}

function isShortMapsLink(url: string): boolean {
  try {
    return ["goo.gl", "maps.app.goo.gl", "app.goo.gl"].includes(new URL(url).hostname.replace(/^www\./, ""));
  } catch {
    return false;
  }
}

// Validates (alerting on the first problem) and turns the Google Maps link
// into coordinates. null = invalid, nothing to save. requireContact: a venue
// owner's request also needs the address, city and a contact number.
export async function buildVenuePayload(form: VenueFormState, opts: { requireContact?: boolean } = {}): Promise<VenueFormPayload | null> {
  const fail = (title: string, message: string) => {
    Alert.alert(title, message);
    return null;
  };
  if (!isValidName(form.name)) return fail("Invalid Name", `Venue name must be ${NAME_REQUIREMENT_HINT}.`);
  if (opts.requireContact) {
    if (!form.address.trim()) return fail("Address Required", "Please enter your venue's address.");
    if (!form.city.trim()) return fail("City Required", "Please enter your venue's city.");
    if (form.contactPhone.replace(/\D/g, "").length < 7) return fail("Contact Phone Required", "Please enter a valid contact phone number.");
  }
  if (looksLikeLink(form.address)) return fail("Invalid Address", "Address can't contain a link. Paste the Google Maps link in the field below instead.");
  if (looksLikeLink(form.city)) return fail("Invalid City", "City can't contain a link. Paste the Google Maps link in the field below instead.");
  if (form.startTime && !/^\d{2}:\d{2}$/.test(form.startTime)) return fail("Invalid Time", "Start time must be in HH:MM format, e.g. 06:00.");
  if (form.endTime && !/^\d{2}:\d{2}$/.test(form.endTime)) return fail("Invalid Time", "End time must be in HH:MM format, e.g. 23:00.");
  const trimmedRating = form.rating.trim();
  const ratingValue = trimmedRating ? Number(trimmedRating) : 0;
  if (trimmedRating && (Number.isNaN(ratingValue) || ratingValue < 0 || ratingValue > 5)) return fail("Invalid Rating", "Rating must be a number between 0 and 5, e.g. 4.5.");
  const trimmedLink = form.mapsLink.trim();
  let coords: { lat: number; lng: number } | null = null;
  if (trimmedLink) {
    coords = await extractCoordsFromGoogleMapsLink(trimmedLink);
    if (!coords) {
      // A browser can't follow a maps.app.goo.gl short link (cross-origin),
      // so on the web the full link from the address bar is needed.
      return fail(
        "Couldn't Read That Link",
        isShortMapsLink(trimmedLink)
          ? "Short maps.app.goo.gl links can't be read in a web browser. Open the link, then copy the full Google Maps address from your browser's address bar and paste it here."
          : "No location could be found in this Google Maps link. Open the pin in Google Maps, use Share, and paste that link here."
      );
    }
  }
  return {
    name: capitalizeFirstLetter(form.name),
    description: form.description.trim() || null,
    address: form.address.trim() || null,
    city: form.city.trim() || null,
    maps_link: trimmedLink || null,
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    start_time: form.startTime || null,
    end_time: form.endTime || null,
    contact_phone: form.contactPhone.trim() || null,
    whatsapp_number: form.whatsappNumber.trim() || null,
    rating: ratingValue,
    rules_and_policies: form.rulesAndPolicies.trim() || null,
    amenities: form.amenities,
    isactive: form.isactive,
  };
}
