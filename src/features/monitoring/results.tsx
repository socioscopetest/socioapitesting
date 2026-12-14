import { Activity, Heart, MessageCircle, Share2, Eye, Radio, Code2, ExternalLink, BadgeCheck, FileSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { display, metric, dateWIB, asRecord, profileMetricValues, type Item, type Platform, type Action } from './data';

export function ResultCard({ item, index, platform, action, onInspect, onViewDetail, allowDetail = true }: { item: Item; index: number; platform: Platform; action: Action; onInspect: (item: Item) => void; onViewDetail?: (item: Item) => void; allowDetail?: boolean }) {
  const profile = action === 'search_profile';
  const author = asRecord(item['author']);
  const broadcast = platform === 'tv' || platform === 'radio';
  const name = broadcast ? item['source_name'] : profile ? item['fullname'] ?? item['name'] : item['author_name'] ?? item['sender_name'] ?? author['name'] ?? asRecord(item['domain'])['domain_name'];
  const username = broadcast ? item['source_type'] : profile ? item['username'] : item['author_username'] ?? item['sender_username'] ?? author['username'];
  const initials = display(name).split(' ').slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const stats = asRecord(item['metrics']);
  const profileValues = profileMetricValues(item, platform);
  const tags = Array.isArray(item['hashtags']) ? item['hashtags'].map(String) : [];
  const avatar = profile ? item['avatar'] ?? item['profile_picture'] : item['author_avatar'] ?? item['sender_avatar'];
  const images = Array.isArray(item['images']) ? item['images'].map(asRecord).filter(media => typeof media['original_url'] === 'string') : [];
  const videos = Array.isArray(item['videos']) ? item['videos'].map(asRecord).filter(media => typeof media['original_url'] === 'string') : [];
  const metricValues = broadcast ? [] : profile ? [
    ['Followers', profileValues.followers, Eye], ['Following', profileValues.following, Radio], ['Likes/Fav', profileValues.likes, Heart], [platform === 'tiktok' ? 'Videos' : 'Posts', profileValues.posts, Activity],
  ] as const : [
    ['Engage', item['engagement'] ?? stats['engagement'], Activity], ['Likes', item['likes'] ?? item['like_count'] ?? stats['likes'], Heart], ['Comments', item['comments'] ?? item['comment_count'] ?? stats['comments'], MessageCircle], ['Shares', item['shares'] ?? item['share_count'] ?? stats['shares'], Share2], ['Views', item['views'] ?? item['impression'] ?? stats['views'] ?? stats['impression'], Eye], ['Reach', item['reach'] ?? stats['reach'], Radio],
  ] as const;
  const fallback = username && platform === 'twitter' ? `https://x.com/${username}` : username && platform === 'instagram' ? `https://www.instagram.com/${username}/` : username && platform === 'tiktok' ? `https://www.tiktok.com/@${username}${!profile && item['original_id'] ? `/video/${item['original_id']}` : ''}` : username && platform === 'threads' ? `https://threads.com/@${username}` : undefined;
  const candidate = typeof item['url'] === 'string' ? item['url'] : typeof item['sender_url'] === 'string' ? item['sender_url'] : fallback;
  const url = candidate && /^https:\/\//.test(candidate) ? candidate : undefined;
  const newsDomain = asRecord(item['domain'])['domain_name'];
  const tiktokVideoId = platform === 'tiktok' && !profile
    ? (typeof item['original_id'] === 'string' && /^\d+$/.test(item['original_id']) ? item['original_id'] : candidate?.match(/\/video\/(\d+)/)?.[1])
    : undefined;
  const tiktokEmbedUrl = tiktokVideoId ? `https://www.tiktok.com/player/v1/${tiktokVideoId}?music_info=1&description=1` : undefined;
  const broadcastDate = typeof item['time_start'] === 'number' ? item['time_start'] * 1000 : item['date'];
  const mediaPath = typeof item['file_path'] === 'string' && /^https:\/\//.test(item['file_path']) ? item['file_path'] : undefined;
  const detailIdValue = item['original_id'] ?? item['post_id'] ?? item['id'];
  const detailId = typeof detailIdValue === 'string' || typeof detailIdValue === 'number' ? String(detailIdValue).trim() : '';
  const detailSupported = ['instagram', 'tiktok', 'twitter', 'facebook', 'youtube', 'threads'].includes(platform);
  const canViewDetail = allowDetail && !profile && !broadcast && action === 'search_post' && detailSupported && Boolean(detailId) && !['reply', 'comment'].includes(String(item['type'] ?? '').toLowerCase());
  return <article className="post-card">
    <div className="post-body">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`avatar ${index % 3 === 1 ? 'rose' : index % 3 === 2 ? 'neutral' : ''}`}>{typeof avatar === 'string' && /^https:\/\//.test(avatar) ? <img src={avatar} alt={`${display(name)} avatar`} className="h-full w-full rounded-full object-cover" /> : initials}</div>
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-[13px] font-bold">{display(name)}</h3>{profile ? <span className={`flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[9px] ${item['verified'] || item['is_verified'] ? 'text-primary' : 'text-muted-foreground'}`}>{item['verified'] || item['is_verified'] ? <><BadgeCheck size={11} /> Verified</> : 'Standard'}</span> : <span className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">{display(item['lang'])}</span>}</div><p className="mt-1 text-[11px] text-muted-foreground">{username ? `@${username}` : 'N/A'}</p></div>
        </div>
        {!profile && <time className="shrink-0 text-right text-[9px] text-muted-foreground">{dateWIB(broadcast ? broadcastDate : item['published_at'] ?? (typeof item['publish_date'] === 'number' ? item['publish_date'] * 1000 : item['publish_date']))}</time>}
      </div>
      <p className="post-text whitespace-pre-line">{display(profile ? item['bio'] : item['title'] || item['text'] || item['post'])}</p>
      {broadcast && mediaPath && (platform === 'tv' ? <video controls preload="none" className="mt-3 w-full rounded-md border border-border" src={mediaPath}>Browser tidak mendukung pemutar video.</video> : <audio controls preload="none" className="mt-3 w-full" src={mediaPath}>Browser tidak mendukung pemutar audio.</audio>)}
      {broadcast && typeof item['text_segments'] === 'string' && <details className="mt-3 rounded-md border border-border bg-background p-3"><summary className="cursor-pointer text-[11px] font-semibold">Transkrip bertimestamp</summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-[10px] leading-5 text-muted-foreground">{item['text_segments']}</pre></details>}
      {broadcast && Array.isArray(item['keywords']) && <div className="mt-2 flex flex-wrap gap-2">{(item['keywords'] as unknown[]).map((tag, i) => <span key={i} className="hashtag">#{String(tag)}</span>)}</div>}
      {broadcast && <p className="mt-2 text-[10px] text-muted-foreground">Durasi: {display(item['file_len'])} detik · Status: {display(item['status'])} · Topik: {display(item['topic'])}</p>}
      {!profile && platform === 'news' && typeof item['text'] === 'string' && Boolean(item['title']) && <p className="mt-2 line-clamp-4 whitespace-pre-line text-[11px] leading-6 text-muted-foreground">{display(item['text'])}</p>}
      {!profile && platform === 'news' && typeof newsDomain === 'string' && <p className="mt-2 text-[10px] font-medium text-primary">{newsDomain}</p>}
      {!profile && tiktokEmbedUrl && <div className="tiktok-embed-shell mt-4"><iframe key={tiktokVideoId} src={tiktokEmbedUrl} title={`TikTok video ${tiktokVideoId}`} loading="lazy" allow="fullscreen; autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>}
      {!profile && images.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2">{images.slice(0, 4).map((media, i) => <img key={String(media['id'] ?? i)} src={String(media['original_url'])} alt={String(media['caption'] ?? `Post image ${i + 1}`)} loading="lazy" className="max-h-64 w-full rounded-md border border-border object-cover" />)}</div>}
      {!profile && videos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{videos.map((media, i) => <a key={String(media['id'] ?? i)} href={String(media['original_url'])} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded border border-border px-3 py-2 text-[10px] text-primary"><ExternalLink size={12} />Buka video {i + 1}</a>)}</div>}
      {tags.length > 0 && <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">{tags.map((tag, i) => <span key={`${tag}-${i}`} className="hashtag">#{tag.replace(/^#/, '')}</span>)}</div>}
      <div className={profile ? 'mt-5 grid grid-cols-2 gap-4 rounded-md border border-border bg-background p-4 sm:grid-cols-4' : 'metrics-grid'}>
        {metricValues.map(([label, value, Icon]) => <div className={profile ? '' : 'metric'} key={label}><div className="metric-label"><Icon />{label}</div><p className={`metric-value ${label === 'Engage' ? 'text-primary' : ''}`}>{metric(value)}</p></div>)}
      </div>
    </div>
    <div className="post-footer"><span className="max-w-[42%] truncate font-mono text-[9px] text-muted-foreground" title={display(item['original_id'])}>ID: {display(item['original_id'])}</span><div className="flex items-center gap-1"><Button variant="ghost" size="sm" className="text-[10px] text-muted-foreground" title="Inspect Item JSON" aria-label={`Inspect JSON ${display(name)}`} onClick={() => onInspect(item)}><Code2 /> <span className="hidden sm:inline">Inspect JSON</span></Button>{canViewDetail && <Button variant="outline" size="sm" className="text-[10px]" onClick={() => onViewDetail?.(item)} disabled={!onViewDetail}><FileSearch />Detail</Button>}{url && <Button asChild variant="ghost" size="sm" className="text-[10px] text-primary"><a href={url} target="_blank" rel="noopener noreferrer">Buka di {platform === 'tiktok' ? 'TikTok' : platform === 'instagram' ? 'Instagram' : platform === 'facebook' ? 'Facebook' : platform === 'youtube' ? 'YouTube' : platform === 'threads' ? 'Threads' : platform === 'news' ? 'News' : 'X / Twitter'} <ExternalLink /></a></Button>}</div></div>
  </article>;
}


export function PostDetailDialog({ open, onOpenChange, platform, postId, httpStatus, loading, error, payload, creditsUsed }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: Platform;
  postId: string;
  httpStatus: number | null;
  loading: boolean;
  error: string;
  payload: Item | null;
  creditsUsed: number | null;
}) {
  const records = Array.isArray(payload?.['data']) ? (payload?.['data'] as unknown[]).map(asRecord) : [];
  const item = records[0] ?? {};
  const author = item['sender_name'] ?? item['author_name'] ?? item['sender_username'] ?? 'Penulis tidak tersedia';
  const text = item['post'] ?? item['text'] ?? item['title'] ?? 'Konten tidak tersedia pada respons.';
  const metrics = [
    ['Engagement', item['engagement']], ['Likes', item['likes'] ?? item['like_count']],
    ['Comments', item['comments'] ?? item['comment_count']], ['Shares', item['shares'] ?? item['share_count']],
    ['Views', item['views'] ?? item['view_count']],
  ].filter(([, value]) => value !== undefined && value !== null);
  const images = Array.isArray(item['images']) ? item['images'].map(asRecord).map(media => media['original_url'] ?? media['url']).filter((value): value is string => typeof value === 'string' && /^https:\/\//.test(value)) : [];
  const videos = Array.isArray(item['videos']) ? item['videos'].map(asRecord).map(media => media['original_url'] ?? media['url']).filter((value): value is string => typeof value === 'string' && /^https:\/\//.test(value)) : [];
  const publishedAt = item['publish_date'] ?? item['time'];
  const publishedDate = typeof publishedAt === 'number' && publishedAt < 1_000_000_000_000 ? publishedAt * 1000 : publishedAt;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
      <DialogTitle>Detail {platform === 'youtube' ? 'Video' : 'Postingan'} {platform.toUpperCase()}</DialogTitle>
      <DialogDescription>ID: {postId} · {httpStatus === null ? 'Menunggu respons' : `HTTP ${httpStatus}`} · {creditsUsed === null ? 'Kredit tidak dilaporkan' : `${creditsUsed} kredit`}</DialogDescription>
      {loading ? <div role="status" className="py-12 text-center text-sm text-muted-foreground">Mengambil detail dari SocioAPI…</div>
        : error ? <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>
        : payload ? <div className="space-y-4">
          <section className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs font-semibold text-primary">{String(author)}</p>
            <p className="mt-3 whitespace-pre-line text-sm leading-6">{String(text)}</p>
            <p className="mt-3 text-[11px] text-muted-foreground">{dateWIB(publishedDate)}</p>
          </section>
          {metrics.length > 0 && <section className="grid grid-cols-2 gap-2 sm:grid-cols-5">{metrics.map(([label, value]) => <div key={String(label)} className="rounded-md border border-border p-3"><p className="text-[10px] text-muted-foreground">{String(label)}</p><p className="mt-1 text-sm font-semibold">{metric(value)}</p></div>)}</section>}
          {images.length > 0 && <section className="grid grid-cols-2 gap-2">{images.slice(0, 8).map((src, index) => <img key={src + index} src={src} alt={`Media postingan ${index + 1}`} loading="lazy" className="max-h-72 w-full rounded-md border border-border object-contain" />)}</section>}
          {videos.length > 0 && <section className="space-y-2">{videos.slice(0, 4).map((src, index) => <a key={src + index} href={src} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-xs text-primary"><ExternalLink size={13} />Buka video {index + 1}</a>)}</section>}
          {records.length === 0 && <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">SocioAPI merespons, tetapi tidak mengembalikan data detail untuk ID ini.</p>}
          <details className="rounded-md border border-border p-3"><summary className="cursor-pointer text-xs font-semibold">Lihat respons JSON lengkap</summary><pre className="raw-json mt-3 max-h-72 overflow-auto">{JSON.stringify(payload, null, 2)}</pre></details>
        </div> : null}
    </DialogContent>
  </Dialog>;
}
