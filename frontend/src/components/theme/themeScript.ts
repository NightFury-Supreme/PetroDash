export const THEME_STORAGE_KEY = 'petrodash_theme';

export const THEME_INIT_SCRIPT = `(function(){try{var k='${THEME_STORAGE_KEY}';var m='system';try{var s=localStorage.getItem(k);if(s==='light'||s==='dark'||s==='system')m=s;}catch(e){}var d=false;try{d=window.matchMedia('(prefers-color-scheme: dark)').matches;}catch(e){}var r=m==='system'?(d?'dark':'light'):m;var el=document.documentElement;el.dataset.theme=r;el.style.colorScheme=r;if(r==='dark'){el.classList.add('dark');}else{el.classList.remove('dark');}}catch(e){}})();`;
