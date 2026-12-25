const copy = {
  en: {
    title: 'A Kaleidoscope of Girls and Bubbles',
    chapters: ['Prologue · Solitude', '1 · Two Uninvited Guests', '2 · Three Secrets', '3 · Four-Layer Roasted Milk Tea', '4 · Five Chocolates', '5 · Six Past Six', 'Epilogue · A Play on Words'],
    intro: 'School, café shifts and life under one roof in Ōu, with Imagawa, Nanako and Mizuhara.',
    notice: 'Volume 1 · English translation · Not yet proofread.',
    gallery: 'Volume 1 illustrations', view: '8 illustrations in reading order. Select an image to see it in full.',
    plates: ['At the mirror', 'Straightening the bow', 'Nanako catches Imagawa in a maid uniform', 'A star by the window', '“I’m his mother!”', 'Five chocolates in the evening sun', 'Mizuhara outside the convenience store', 'Six past six, a bench and a rabbit'],
    list: 'Volume 1 · Contents', start: 'Read the prologue ↗', back: '← Contents', prev: '← Previous', next: 'Next →', end: 'Contents →',
  },
  ja: {
    title: '少女気泡万華鏡',
    chapters: ['序章　Solitude', '第一章　二人の招かれざる客', '第二章　三つの秘密', '第三章　四層仕立てのローストミルクティー', '第四章　五粒のチョコレート', '第五章　六時六分', '終章　言葉遊び'],
    intro: '奥羽の街で、今川、奈奈子、水原の三人が織りなす、学校と喫茶店とひとつ屋根の下の物語。',
    notice: '第一巻・日本語訳は未校正です。',
    gallery: '第一巻の挿絵', view: '本編の掲載順に全8枚。画像を選ぶと拡大できます。',
    plates: ['鏡の前で', 'リボンを直す', 'メイド姿の今川を見つけた奈奈子', '窓辺の大スター', '「今川秒の母です！」', '夕日と五粒のチョコレート', 'コンビニの窓の向こうの水原', '六時六分、ベンチとうさぎ'],
    list: '第一巻・目次', start: '序章を読む ↗', back: '← 目次に戻る', prev: '← 前へ', next: '次へ →', end: '目次へ →',
  }
};

export function mountEdition(main) {
  const lang = new URLSearchParams(location.search).get('edition');
  if (lang !== 'en' && lang !== 'ja') return;
  const t = copy[lang];
  main.dataset.edition = lang;
  main.lang = lang;
  main.querySelectorAll('.book-editions a').forEach(a=>{
    if (a.lang===lang) a.setAttribute('aria-current','true');
    else a.removeAttribute('aria-current');
  });
  const chapter = location.pathname.match(/volume-1-(\d)\.html$/)?.[1];
  const gallery = !!main.querySelector('.gallery');
  const title = gallery ? t.gallery : chapter ? t.chapters[chapter] : t.title;
  const put = (el,text) => {
    if(!el) return;
    el.lang = lang;
    el.translate = false;
    el.textContent = text;
  };
  const heading=main.querySelector('h1');
  put(heading,title);
  if (chapter && lang==='ja' && title.includes('　')) {
    const [number, name]=title.split('　');
    const span=document.createElement('span');
    span.style.display='inline-block';
    span.textContent=name;
    heading.replaceChildren(number+'　',span);
  }
  document.title = title + ' · FlashBlank7';
  put(main.querySelector('.eyebrow'), chapter || gallery ? t.title : (lang==='ja'?'小説':'FICTION'));
  put(main.querySelector('.lede'),gallery?t.view:chapter?'':t.intro);
  put(main.querySelector('.meta'),t.list);
  put(main.querySelector('.button-link'),t.start);
  put(main.querySelector('.book-extras a'),t.gallery+' ↗');
  put(main.querySelector('.reader-bar > a, .text-link'),t.back);
  put(main.querySelector('.toc summary'),t.list);
  main.querySelectorAll('.chapter-list a span:first-child,.toc a').forEach((el,i)=>put(el,t.chapters[i]));
  main.querySelectorAll('.chapter-nav a').forEach(a=>put(a, a.pathname.endsWith('/')?t.end:a.textContent.startsWith('←')?t.prev:t.next));
  main.querySelectorAll('.gallery figcaption').forEach((el,i)=>put(el,t.plates[i]));
  main.querySelectorAll('img').forEach(img=>{
    const code=img.src.match(/-p(\d+)\.webp/);
    img.alt=code?t.plates[Number(code[1])-8]:t.title;
  });
  main.querySelectorAll('a[href^="/library/kaleidoscope/"]').forEach(a=>{
    if(a.closest('.book-editions')) return;
    const url=new URL(a.href);
    url.searchParams.set('edition',lang);
    a.href=url.pathname+url.search+url.hash;
  });

  const note=document.createElement('div');
  note.className='edition-note';
  note.setAttribute('role','status');
  main.querySelector('.book-editions').after(note);
  put(note,t.notice);
  if(!chapter)return;
  const article=main.querySelector('.novel');
  const translated=main.querySelector('template[data-text="'+lang+'"]').content;
  const paragraphs=article.querySelectorAll('p');
  const lines=translated.querySelectorAll('p');
  if (paragraphs.length!==lines.length) throw new Error('Incomplete edition: '+lang+' '+chapter);
  article.lang=lang;
  paragraphs.forEach((p,i)=>{
    p.replaceChildren(...lines[i].cloneNode(true).childNodes);
    if (lang==='ja' && /^[「『]/.test(p.textContent)) p.classList.add('speech');
  });
}
