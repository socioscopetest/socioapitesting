export type KolPlatform = 'instagram' | 'tiktok' | 'twitter' | 'threads' | 'youtube';
export type KolFilter = { min_followers:number; min_avg_likes:number; min_avg_comments:number; min_views:number; min_engagement_rate:number; min_posts:number; active_within_days:number; require_original_content:boolean; excluded_account_types:string[] };
export type KolEvaluation = { status:'KANDIDAT_KOL'|'AKUN_BESAR'|'MICRO_NICHE_KOL'|'ENGAGEMENT_RENDAH'|'PERLU_VERIFIKASI'|'TIDAK_MEMENUHI'; passed:boolean; reasons:string[]; missing_metrics:string[]; metrics:Record<string,number|null>; account_key:string; username:string|null; display_name:string|null; profile_url:string|null; avatar_url:string|null; account_type:string|null; last_active_at:string|null };
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const pick=(o:Record<string,unknown>,keys:string[]):unknown=>{for(const k of keys){const v=o[k];if(v!==undefined&&v!==null&&v!=='')return v;}return undefined;};
const num=(v:unknown):number|null=>{if(typeof v==='number'&&Number.isFinite(v))return v;if(typeof v==='string'&&v.trim()&&Number.isFinite(Number(v)))return Number(v);return null;};
const date=(v:unknown):string|null=>{if(typeof v!=='string'&&typeof v!=='number')return null;const d=new Date(v);return Number.isNaN(d.getTime())?null:d.toISOString();};
export function evaluateKolAccount(platform:KolPlatform,item:Record<string,unknown>,filter:KolFilter,now=new Date()):KolEvaluation{
 const stats={...record(item['metrics']),...record(item['statistics'])};const user=record(item['user']);const owner=record(item['owner']);const author=record(item['author']);const profile=record(item['profile']);
 const followers=num(pick(item,['followers','follower_count','subscriber_count','subscribers'])??pick(stats,['followers','follower_count','subscriber_count'])??pick(user,['followers','follower_count'])??pick(profile,['followers','follower_count'])??pick(author,['followers','follower_count','subscriber_count'])??pick(owner,['followers','follower_count','subscriber_count']));
 const following=num(pick(item,['following','following_count'])??pick(stats,['following','following_count'])??pick(user,['following','following_count']));
 const nestedPosts=Array.isArray(item['latest_posts'])?item['latest_posts']:Array.isArray(item['recent_posts'])?item['recent_posts']:Array.isArray(item['posts'])?item['posts']:[];
 const postItems=nestedPosts.length?nestedPosts:((pick(item,['like_count','likes','favorite_count','comment_count','comments','view_count','views','play_count'])!==undefined)?[item]:[]);
 const postLikes=postItems.map(v=>num(pick(record(v),['likes','like_count','favorite_count']))).filter((v):v is number=>v!==null);
 const likes=num(pick(item,['avg_likes','average_likes','likes_avg'])??pick(stats,['avg_likes','average_likes'])??pick(author,['avg_likes','average_likes'])??pick(owner,['avg_likes','average_likes']))??(postLikes.length?postLikes.reduce((a,b)=>a+b,0)/postLikes.length:null);
 const postComments=postItems.map(v=>num(pick(record(v),['comments','comment_count']))).filter((v):v is number=>v!==null);
 const comments=num(pick(item,['avg_comments','average_comments','comments_avg'])??pick(stats,['avg_comments','average_comments'])??pick(author,['avg_comments','average_comments'])??pick(owner,['avg_comments','average_comments']))??(postComments.length?postComments.reduce((a,b)=>a+b,0)/postComments.length:null);
 const postViews=postItems.map(v=>num(pick(record(v),['views','view_count','play_count']))).filter((v):v is number=>v!==null);
 const views=num(pick(item,['avg_views','average_views','views','view_count','video_views'])??pick(stats,['avg_views','average_views','views','view_count'])??pick(author,['avg_views','average_views','views'])??pick(owner,['avg_views','average_views','views']))??(postViews.length?postViews.reduce((a,b)=>a+b,0)/postViews.length:null);
 const posts=num(pick(item,['posts_count','post_count','event_count','video_count','videos'])??pick(stats,['posts_count','post_count','video_count'])??pick(author,['posts_count','post_count','video_count'])??pick(owner,['posts_count','post_count','video_count']));
 const explicitEr=num(pick(item,['engagement_rate','engagementRate'])??pick(stats,['engagement_rate','engagementRate']));
 const er=explicitEr??(followers&&followers>0&&likes!==null&&comments!==null?((likes+comments)/followers)*100:null);
 const postDates=postItems.map(v=>date(pick(record(v),['created_at','published_at','timestamp','created_time']))).filter((v):v is string=>v!==null).sort();
 const last=date(pick(item,['last_active_at','last_post_at','last_posted_at','updated_at','created_at'])??pick(stats,['last_active_at','last_post_at']))??postDates.at(-1)??null;
 const username=String(pick(item,['username','unique_id','handle','channel_name'])??pick(user,['username','unique_id'])??pick(author,['username'])??pick(owner,['username'])??'')||null;
 const displayName=String(pick(item,['full_name','fullname','name','title','display_name'])??pick(user,['full_name','name'])??pick(author,['name'])??'')||null;
 const accountKey=(username??String(pick(item,['id','user_id','channel_id'])??pick(user,['id','user_id'])??pick(profile,['id'])??'' )).toLowerCase();
 const url=pick(item,['profile_url','url','external_url','channel_url'])??pick(profile,['url']);
 const avatar=pick(item,['avatar','avatar_url','profile_picture','thumbnail'])??pick(user,['avatar','profile_picture']);
 const accountType=String(pick(item,['account_type','category','type'])??'')||null;
 const originality=pick(item,['is_original','original_content','is_original_content']);
 const isOriginal=typeof originality==='boolean'?originality:typeof originality==='string'?['true','original','yes'].includes(originality.toLowerCase()):null;
 const missing:string[]=[];if(filter.require_original_content&&isOriginal===null)missing.push('originality');if(filter.excluded_account_types.length>0&&accountType===null)missing.push('account_type');if(followers===null)missing.push('followers');if((platform==='tiktok'||platform==='youtube')&&views===null)missing.push('views');if(likes===null)missing.push('likes');if(comments===null)missing.push('comments');if(posts===null)missing.push('post_count');if(last===null)missing.push('last_active_at');
 const reasons:string[]=[];let failed=false;let weak=false;
 const microNiche=followers!==null&&followers>=Math.max(1000,Math.floor(filter.min_followers/5))&&followers<filter.min_followers&&er!==null&&er>=filter.min_engagement_rate;
 const check=(label:string,value:number|null,min:number)=>{if(value===null){reasons.push(label+': data tidak tersedia dari SocioAPI.');return;}if(value<min){if(label==='Followers'&&microNiche){reasons.push('Followers: '+value+' di bawah ambang akun besar '+min+', tetapi dipertimbangkan sebagai Micro/Niche KOL karena engagement rate memenuhi.');return;}failed=true;reasons.push(label+': '+value+' di bawah minimum '+min+'.');}else reasons.push(label+': memenuhi ('+value+' ≥ '+min+').');};
 check('Followers',followers,filter.min_followers);
 check('Rata-rata likes',likes,filter.min_avg_likes);
 check('Rata-rata komentar',comments,filter.min_avg_comments);
 if(platform==='tiktok'||platform==='youtube')check('Views',views,filter.min_views);
 if(er===null){reasons.push('Engagement rate: tidak dapat dihitung karena metrik interaksi/followers tidak lengkap.');}else if(er<filter.min_engagement_rate){failed=true;reasons.push('Engagement rate: '+er.toFixed(2)+'% di bawah minimum '+filter.min_engagement_rate+'%.');}else reasons.push('Engagement rate: memenuhi ('+er.toFixed(2)+'%).');
 check('Jumlah konten',posts,filter.min_posts);
 if(last){const age=(now.getTime()-new Date(last).getTime())/86400000;if(filter.active_within_days>0&&age>filter.active_within_days){failed=true;reasons.push('Aktivitas terakhir '+Math.floor(age)+' hari lalu, melewati batas '+filter.active_within_days+' hari.');}else reasons.push('Aktivitas akun masih dalam rentang yang ditentukan.');}else reasons.push('Aktivitas terakhir: data tidak tersedia dari SocioAPI.');
 if(filter.require_original_content){if(isOriginal===false){failed=true;reasons.push('Konten orisinal: profil tidak memenuhi persyaratan konten orisinal.');}else if(isOriginal===true)reasons.push('Konten orisinal: indikator SocioAPI menyatakan orisinal.');else reasons.push('Konten orisinal: indikator tidak tersedia dari SocioAPI.');}
 if(accountType&&filter.excluded_account_types.some(x=>accountType.toLowerCase().includes(x.toLowerCase()))){failed=true;reasons.push('Jenis akun "'+accountType+'" termasuk pengecualian.');}else if(filter.excluded_account_types.length>0&&!accountType){reasons.push('Jenis akun: data tidak tersedia dari SocioAPI; pengecualian kategori belum dapat dipastikan.');}
 if(followers!==null&&followers>=filter.min_followers&&er!==null&&er<filter.min_engagement_rate)weak=true;
 if(!accountKey){missing.push('account_identifier');reasons.push('Identitas akun tidak tersedia; profil tidak dapat disimpan sebagai kandidat.');}
 let status:KolEvaluation['status'];
 if(!accountKey)status='PERLU_VERIFIKASI';else if(failed)status=weak?'ENGAGEMENT_RENDAH':followers!==null&&followers>=filter.min_followers?'AKUN_BESAR':'TIDAK_MEMENUHI';else if(missing.length)status='PERLU_VERIFIKASI';else if(microNiche)status='MICRO_NICHE_KOL';else if(followers!==null&&followers>=filter.min_followers)status='KANDIDAT_KOL';else status='TIDAK_MEMENUHI';
 return {status,passed:status==='KANDIDAT_KOL'||status==='MICRO_NICHE_KOL',reasons,missing_metrics:[...new Set(missing)],metrics:{followers,following,avg_likes:likes,avg_comments:comments,views,engagement_rate:er,post_count:posts},account_key:accountKey,username,display_name:displayName,profile_url:typeof url==='string'?url:null,avatar_url:typeof avatar==='string'?avatar:null,account_type:accountType,last_active_at:last};
}
