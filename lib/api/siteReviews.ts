import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import FALLBACK from '../site/reviews.json';

// Reviews of the public site (home page band, hero line), kept by hand in
// the super admin (page « Avis ») from Cantia's Trustpilot page. The site
// starts from lib/site/reviews.json (what the build pre-renders, and what
// shows if the database can't be reached) and swaps in the live list.

export interface SiteReview {
  id?: string;
  name: string;
  rating: number;
  title: string;
  text: string;
  date: string;
  visible?: boolean;
}

export interface SiteReviewSettings {
  rating: number | null;
  show_in_hero: boolean;
}

const FALLBACK_REVIEWS: SiteReview[] = (FALLBACK as { name: string; rating: number; title: string; text: string; date: string }[]).map((r) => ({ ...r }));

function fromRow(r: any): SiteReview {
  return { id: r.id, name: r.name, rating: r.rating, title: r.title ?? '', text: r.body, date: r.review_date, visible: r.visible };
}

let cache: Promise<{ reviews: SiteReview[]; settings: SiteReviewSettings } | null> | null = null;

function loadPublic() {
  if (!cache) {
    cache = (async () => {
      try {
        const [{ data: rows, error }, { data: settings }] = await Promise.all([
          supabase.from('site_reviews').select('*').eq('visible', true).order('review_date', { ascending: false }).order('created_at', { ascending: false }),
          supabase.from('site_review_settings').select('rating, show_in_hero').maybeSingle(),
        ]);
        if (error || !rows) return null;
        return {
          reviews: rows.map(fromRow),
          settings: { rating: settings?.rating != null ? Number(settings.rating) : null, show_in_hero: settings?.show_in_hero ?? true },
        };
      } catch {
        return null;
      }
    })();
  }
  return cache;
}

export function useSiteReviews(): { reviews: SiteReview[]; settings: SiteReviewSettings } {
  const [state, setState] = useState<{ reviews: SiteReview[]; settings: SiteReviewSettings }>({ reviews: FALLBACK_REVIEWS, settings: { rating: null, show_in_hero: true } });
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
  const row = { name: review.name.trim(), rating: review.rating, title: review.title.trim(), body: review.text.trim(), review_date: review.date, visible: review.visible ?? true, updated_at: new Date().toISOString() };
  const { error } = review.id ? await supabase.from('site_reviews').update(row).eq('id', review.id) : await supabase.from('site_reviews').insert(row);
  return error?.message ?? null;
}

export async function adminDeleteSiteReview(id: string): Promise<string | null> {
  const { error } = await supabase.from('site_reviews').delete().eq('id', id);
  return error?.message ?? null;
}

export async function adminGetSiteReviewSettings(): Promise<SiteReviewSettings> {
  const { data } = await supabase.from('site_review_settings').select('rating, show_in_hero').maybeSingle();
  return { rating: data?.rating != null ? Number(data.rating) : null, show_in_hero: data?.show_in_hero ?? true };
}

export async function adminSaveSiteReviewSettings(patch: Partial<SiteReviewSettings>): Promise<string | null> {
  const { error } = await supabase.from('site_review_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', true);
  return error?.message ?? null;
}
