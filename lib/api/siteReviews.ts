import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import FALLBACK from '../site/reviews.json';

// Reviews of the public site (home page band, hero line, footer), kept by
// hand in the super admin (page « Avis »), copied from the Cantia place on
// Google (and the older ones from Trustpilot: each review keeps its source). The site
// starts from lib/site/reviews.json (what the build pre-renders, and what
// shows if the database can't be reached) and swaps in the live list.

export type ReviewSource = 'google' | 'trustpilot';

// The Cantia place on Google Maps: where people read and write reviews.
// The super admin can replace it (site_review_settings.google_url).
export const GOOGLE_REVIEWS_URL = 'https://maps.app.goo.gl/nbzoiKqe7PVQfqfF6';

export interface SiteReview {
  id?: string;
  source: ReviewSource;
  name: string;
  rating: number;
  title: string;
  text: string;
  date: string;
  visible?: boolean;
}

export interface SiteReviewSettings {
  // Trustpilot score (TrustScore) and number of reviews, as Trustpilot shows them.
  rating: number | null;
  trustpilot_count: number | null;
  show_in_hero: boolean;
  // Google score and number of reviews, as the Google place shows them.
  google_rating: number | null;
  google_count: number | null;
  google_url: string | null;
}

const SETTINGS_COLUMNS = 'rating, trustpilot_count, show_in_hero, google_rating, google_count, google_url';
export const DEFAULT_SETTINGS: SiteReviewSettings = { rating: null, trustpilot_count: null, show_in_hero: true, google_rating: null, google_count: null, google_url: null };

function settingsFrom(row: any): SiteReviewSettings {
  if (!row) return DEFAULT_SETTINGS;
  return {
    rating: row.rating != null ? Number(row.rating) : null,
    trustpilot_count: row.trustpilot_count != null ? Number(row.trustpilot_count) : null,
    show_in_hero: row.show_in_hero ?? true,
    google_rating: row.google_rating != null ? Number(row.google_rating) : null,
    google_count: row.google_count != null ? Number(row.google_count) : null,
    google_url: row.google_url || null,
  };
}

export function googleUrl(settings: SiteReviewSettings): string {
  return settings.google_url || GOOGLE_REVIEWS_URL;
}

// The average of the platforms whose score and number of reviews are set,
// weighted by their number of reviews: 4 on Trustpilot (3 reviews) and 5 on
// Google (2 reviews) give (4×3 + 5×2) / 5 = 4.4 over 5 reviews. Rounded to
// one decimal. Null when no platform has both.
export function combinedScore(settings: SiteReviewSettings): { rating: number; count: number; sources: ReviewSource[] } | null {
  const parts = [
    { source: 'google' as const, rating: settings.google_rating, count: settings.google_count },
    { source: 'trustpilot' as const, rating: settings.rating, count: settings.trustpilot_count },
  ].filter((p): p is { source: ReviewSource; rating: number; count: number } => p.rating != null && p.count != null && p.count > 0);
  if (!parts.length) return null;
  const count = parts.reduce((n, p) => n + p.count, 0);
  const rating = Math.round((parts.reduce((sum, p) => sum + p.rating * p.count, 0) / count) * 10) / 10;
  return { rating, count, sources: parts.map((p) => p.source) };
}

const FALLBACK_REVIEWS: SiteReview[] = (FALLBACK as { source?: ReviewSource; name: string; rating: number; title: string; text: string; date: string }[]).map((r) => ({ ...r, source: r.source ?? 'trustpilot' }));

function fromRow(r: any): SiteReview {
  return { id: r.id, source: r.source === 'google' ? 'google' : 'trustpilot', name: r.name, rating: r.rating, title: r.title ?? '', text: r.body, date: r.review_date, visible: r.visible };
}

let cache: Promise<{ reviews: SiteReview[]; settings: SiteReviewSettings } | null> | null = null;

function loadPublic() {
  if (!cache) {
    cache = (async () => {
      try {
        const [{ data: rows, error }, { data: settings }] = await Promise.all([
          supabase.from('site_reviews').select('*').eq('visible', true).order('review_date', { ascending: false }).order('created_at', { ascending: false }),
          supabase.from('site_review_settings').select(SETTINGS_COLUMNS).maybeSingle(),
        ]);
        if (error || !rows) return null;
        return { reviews: rows.map(fromRow), settings: settingsFrom(settings) };
      } catch {
        return null;
      }
    })();
  }
  return cache;
}

export function useSiteReviews(): { reviews: SiteReview[]; settings: SiteReviewSettings } {
  const [state, setState] = useState<{ reviews: SiteReview[]; settings: SiteReviewSettings }>({ reviews: FALLBACK_REVIEWS, settings: DEFAULT_SETTINGS });
  useEffect(() => {
    let cancelled = false;
    loadPublic().then((live) => {
      if (live && !cancelled) setState(live);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

// Super admin.
export async function adminListSiteReviews(): Promise<SiteReview[]> {
  const { data } = await supabase.from('site_reviews').select('*').order('review_date', { ascending: false }).order('created_at', { ascending: false });
  return (data ?? []).map(fromRow);
}

export async function adminSaveSiteReview(review: SiteReview): Promise<string | null> {
  const row = { source: review.source, name: review.name.trim(), rating: review.rating, title: review.title.trim(), body: review.text.trim(), review_date: review.date, visible: review.visible ?? true, updated_at: new Date().toISOString() };
  const { error } = review.id ? await supabase.from('site_reviews').update(row).eq('id', review.id) : await supabase.from('site_reviews').insert(row);
  return error?.message ?? null;
}

export async function adminDeleteSiteReview(id: string): Promise<string | null> {
  const { error } = await supabase.from('site_reviews').delete().eq('id', id);
  return error?.message ?? null;
}

export async function adminGetSiteReviewSettings(): Promise<SiteReviewSettings> {
  const { data } = await supabase.from('site_review_settings').select(SETTINGS_COLUMNS).maybeSingle();
  return settingsFrom(data);
}

export async function adminSaveSiteReviewSettings(patch: Partial<SiteReviewSettings>): Promise<string | null> {
  const { error } = await supabase.from('site_review_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', true);
  return error?.message ?? null;
}

// Rebuild of the static site (JSON-LD, llms.txt) after a review change.
// The database asks Netlify for a new build two minutes after the last
// change, through a build hook saved here and never read back.
export interface SiteRebuildStatus {
  configured: boolean;
  requested_at: string | null;
  sent_at: string | null;
}

export async function adminGetSiteRebuildStatus(): Promise<SiteRebuildStatus | null> {
  const { data, error } = await supabase.rpc('admin_site_rebuild_status');
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { configured: !!row.configured, requested_at: row.requested_at ?? null, sent_at: row.sent_at ?? null } : null;
}

export async function adminSetSiteRebuildHook(url: string | null): Promise<string | null> {
  const { error } = await supabase.rpc('admin_set_site_rebuild_hook', { p_url: url });
  return error?.message ?? null;
}

export async function adminRequestSiteRebuild(): Promise<string | null> {
  const { error } = await supabase.rpc('admin_request_site_rebuild');
  return error?.message ?? null;
}
