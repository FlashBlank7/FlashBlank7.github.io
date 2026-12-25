const copy = {
  en: {
    title: 'A Kaleidoscope of Girls and Bubbles',
    chapters: ['Prologue · Solitude', '1 · Two Uninvited Guests', '2 · Three Secrets', '3 · Four Parts Roasted Milk Tea', '4 · Five Chocolates', '5 · Six Past Six', 'Epilogue · A Play on Words'],
    intro: 'School, café shifts and life under one roof in Ōu, with Imagawa, Nanako and Mizuhara.',
    notice: 'Unproofread English translation. The complete prologue is available here. Later chapters offer on-device translation in supported browsers.',
    gallery: 'Volume 1 illustrations', view: '8 illustrations in reading order. Select an image to see it in full.',
    plates: ['At the mirror', 'Straightening the bow', 'Nanako catches Imagawa in a maid uniform', 'A star by the window', '“I’m his mother!”', 'Five chocolates in the evening sun', 'Mizuhara outside the convenience store', 'Six past six, a bench and a rabbit'],
    list: 'Volume 1 · Contents', start: 'Read the prologue ↗', back: '← Contents', prev: '← Previous', next: 'Next →', end: 'Contents →',
    machine: 'The text below is the Chinese original. An unproofread English translation can be generated on this device. A language pack may need to be downloaded.',
    button: 'Translate this chapter', busy: 'Translating on this device…', done: 'Machine translation · Not proofread.',
    unavailable: 'On-device translation is unavailable here. Showing the Chinese original. The English prologue is available on all devices.'
  },
  ja: {
    title: '少女気泡万華鏡',
    chapters: ['序章　Solitude', '第一章　二人の招かれざる客', '第二章　三つの秘密', '第三章　四分の焙煎ミルクティー', '第四章　五粒のチョコレート', '第五章　六時六分', '終章　言葉遊び'],
    intro: '奥羽の街で、今川、奈奈子、水原の三人が織りなす、学校と喫茶店とひとつ屋根の下の物語。',
    notice: '日本語訳は未校正です。序章は全文をお読みいただけます。第一章以降は、対応ブラウザで端末内翻訳をご利用いただけます。',
    gallery: '第一巻の挿絵', view: '本編の掲載順に全8枚。画像を選ぶと拡大できます。',
    plates: ['鏡の前で', 'リボンを直す', 'メイド姿の今川を見つけた奈奈子', '窓辺の大スター', '「今川秒の母です！」', '夕日と五粒のチョコレート', 'コンビニの窓の向こうの水原', '六時六分、ベンチとうさぎ'],
    list: '第一巻・目次', start: '序章を読む ↗', back: '← 目次に戻る', prev: '← 前へ', next: '次へ →', end: '目次へ →',
    machine: '以下は中国語の原文です。この端末で日本語に翻訳できます。機械翻訳は未校正です。言語パックのダウンロードが必要な場合があります。',
    button: 'この章を翻訳する', busy: '端末で翻訳中…', done: '日本語版は機械翻訳です。校正は行っていません。',
    unavailable: 'この環境では端末内翻訳が使えないため、中国語の原文を表示しています。日本語版の序章はどの端末でも読めます。'
  }
};

export function mountEdition(main,signal) {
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
  put(main.querySelector('h1'),title);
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
  if(gallery)return;
  const note=document.createElement('div');
  note.className='edition-note';
  note.setAttribute('role','status');
  main.querySelector('.book-editions').after(note);
  put(note,t.notice);
  if(!chapter)return;
  const article=main.querySelector('.novel');
  if(chapter==='0'){
    article.lang=lang;
    article.replaceChildren(main.querySelector('template[data-text="'+lang+'"]').content.cloneNode(true));
    return;
  }
  prepareTranslation(article, note, t, lang, signal).catch(()=>put(note,t.unavailable));
}

async function prepareTranslation(article, note, t, lang, signal) {
  if(!globalThis.Translator?.availability){note.textContent=t.unavailable;return;}
  let options;
  for (const sourceLanguage of ['zh-Hans','zh']) {
    const pair={sourceLanguage,targetLanguage:lang};
    const status=await Translator.availability(pair).catch(()=>'unavailable');
    if(signal.aborted)return;
    if(status!=='unavailable'){options=pair; break;}
  }
  if(!options){note.textContent=t.unavailable;return;}
  note.textContent=t.machine;
  const button=document.createElement('button');
  button.type='button';
  button.textContent=t.button;
  note.append(document.createElement('br'),button);
  button.addEventListener('click',async()=>{
    note.textContent=t.busy;
    let translator;
    try {
      translator=await Translator.create({...options,signal});
      const translated=article.cloneNode(true);
      const paragraphs=translated.querySelectorAll('p:not(.scene-break)');
      let count=0;
      for (const p of paragraphs) {
        signal.throwIfAborted();
        if (/[\u3400-\u9fff]/u.test(p.textContent)) {
          const result=await translator.translate(p.textContent,{signal});
          if (!result.trim()) throw new Error('Empty translation');
          p.textContent=result;
        }
        if(++count%10===0) note.textContent=t.busy+' '+Math.floor(count*100/paragraphs.length)+'%';
      }
      signal.throwIfAborted();
      article.lang=lang;
      article.replaceChildren(...translated.childNodes);
      note.textContent=t.done;
    } catch {
      if(!signal.aborted) note.textContent=t.unavailable;
    } finally { translator?.destroy(); }
  },{signal});
}
