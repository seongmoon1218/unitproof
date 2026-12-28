/**
 * UnitProof — link to the partner site UnitAtlas (Open Agentic Web partner network).
 *
 * UnitProof checks a calculation sheet for unit and dimension errors; UnitAtlas is a
 * separate static site (its own origin) that proves why a unit is wrong from standard
 * definitions, SI prefixes and exact conversion factors. The two sites discover and
 * call each other under the OAW partner-linking rules: UnitProof names the UnitAtlas
 * network URL in its public network file, limits partner contact to the origin in
 * `allowed_peers`, and the runtime asks the visitor on a consent card before any
 * contact.
 *
 * This module only builds URLs and the partner record the agent reads through
 * `website_current_review`. It does no network work.
 */

/** Origin of the partner site (the exact origin listed in the manifest's allowed_peers). */
export const UNITATLAS_ORIGIN = 'https://seongmoon1218.github.io';

/** UnitAtlas page (GitHub Pages project site). */
export const UNITATLAS_SITE_URL = 'https://seongmoon1218.github.io/unitatlas/';

/** UnitAtlas network URL: the folder that holds its agent-manifest.json, then its network name. */
export const UNITATLAS_NETWORK_URL = 'https://seongmoon1218.github.io/unitatlas/unitatlas';

/** The partner record returned to the agent with the current review. */
export interface PartnerLink {
  name: string;
  url: string;
  network: string;
  what: string;
}

export const UNITATLAS_PARTNER: PartnerLink = {
  name: 'UnitAtlas',
  url: UNITATLAS_SITE_URL,
  network: UNITATLAS_NETWORK_URL,
  what: 'deterministic SI unit, dimension, prefix and conversion reference (definitions, factors, traps)',
};

/**
 * The UnitAtlas page address for one unit symbol, e.g. "kPa" → ".../unitatlas/?unit=kPa".
 * The UnitAtlas page opens that unit's reference card (definition, dimension, factor to SI).
 */
export function atlasUnitUrl(symbol: string): string {
  const clean = (symbol ?? '').trim();
  if (!clean) return UNITATLAS_SITE_URL;
  return `${UNITATLAS_SITE_URL}?unit=${encodeURIComponent(clean)}`;
}

/**
 * The distinct unit tokens of a flag to link into UnitAtlas: the declared unit first,
 * then the computed unit. Composite tokens with spaces or very long text are skipped.
 */
export function flagAtlasUnits(flag: { declaredUnit?: string; computedUnit?: string }): string[] {
  const out: string[] = [];
  for (const raw of [flag.declaredUnit, flag.computedUnit]) {
    const token = (raw ?? '').trim();
    if (!token || token.length > 24 || /\s/.test(token)) continue;
    if (!out.includes(token)) out.push(token);
  }
  return out;
}
