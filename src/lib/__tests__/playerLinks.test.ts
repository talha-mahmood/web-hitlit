jest.mock("../supabase", () => ({ supabase: {} }));
jest.mock("../shareLinks", () => ({ SHARE_LINK_DOMAIN: "https://www.hitlit.pk" }));
import { buildPlayerShareUrl, playerCodeFromSlug, slugifyName } from "../playerShare/playerLinks";

describe("player share links", () => {
  it("builds a readable permanent link from name + player ID", () => {
    expect(buildPlayerShareUrl("Waqas Khan", "9BSQAM")).toBe("https://www.hitlit.pk/player/waqas-khan-9BSQAM");
    expect(buildPlayerShareUrl("  Zoë  O'Brien ", "AB12")).toBe("https://www.hitlit.pk/player/zoe-o-brien-AB12");
    expect(buildPlayerShareUrl(null, "AB12")).toBe("https://www.hitlit.pk/player/AB12");
    expect(buildPlayerShareUrl("محمد", "AB12")).toBe("https://www.hitlit.pk/player/AB12");
  });

  it("reads the player ID back from any slug form", () => {
    expect(playerCodeFromSlug("waqas-khan-9BSQAM")).toBe("9BSQAM");
    expect(playerCodeFromSlug("waqas-khan-9bsqam")).toBe("9BSQAM");
    expect(playerCodeFromSlug("9BSQAM")).toBe("9BSQAM");
    expect(playerCodeFromSlug("renamed-player-9BSQAM")).toBe("9BSQAM");
    expect(playerCodeFromSlug("bad-<script>")).toBeNull();
    expect(playerCodeFromSlug("x-")).toBeNull();
  });

  it("slugifies names safely", () => {
    expect(slugifyName("Hamza   Mahmood!!")).toBe("hamza-mahmood");
    expect(slugifyName("")).toBe("");
  });
});
