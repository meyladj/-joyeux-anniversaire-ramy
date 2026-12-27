export interface UsmaTrack {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
}

/**
 * Verified embeddable official Ouled El Bahdja / USM Alger chants on YouTube
 */
export const USMA_TRACKS: UsmaTrack[] = [
  {
    id: 'Q2RTulkKuDs',
    title: '5 Juillet (1937 - 2019)',
    artist: 'Ouled El Bahdja',
    subtitle: 'Clip officiel · Hymne Rouge & Noir',
  },
  {
    id: '01r1xcdVVOE',
    title: 'Usma Wa3ra — لياسما واعرة',
    artist: 'Ouled El Bahdja',
    subtitle: 'Audio officiel · Soustara',
  },
  {
    id: 'caFZXL4GjbU',
    title: 'Wladha Les Champions — ولادها ليشومبيو',
    artist: 'Ouled El Bahdja',
    subtitle: 'Audio officiel · USM Alger',
  },
  {
    id: 'G5HZDyS-L0U',
    title: 'Nar El Hamra — نار الحمرة',
    artist: 'Ouled El Bahdja',
    subtitle: 'Chant officiel · Virage',
  },
  {
    id: 'sTgglTd7xWw',
    title: 'Azma w Victoire',
    artist: 'Ouled El Bahdja',
    subtitle: 'Version stade · Ambiance supporters',
  },
  {
    id: 'Q8S2JxjwrdU',
    title: 'Wlid El Virage — وليد الفيراج',
    artist: 'Ouled El Bahdja',
    subtitle: 'Chant officiel · El Bahdja',
  },
];

export interface UsmaModalController {
  open: (trackIndex?: number) => void;
  close: () => void;
  isOpen: () => boolean;
}

export function initUsmaModal(onRelightRequested: () => void): UsmaModalController {
  const modalEl = document.getElementById('usma-modal') as HTMLDivElement;
  const playerSlot = document.getElementById('usma-player-slot') as HTMLDivElement;
  const playlistEl = document.getElementById('usma-playlist') as HTMLDivElement;
  const trackTitleEl = document.getElementById('usma-track-title') as HTMLDivElement;
  const trackMetaEl = document.getElementById('usma-track-meta') as HTMLDivElement;
  const youtubeLinkEl = document.getElementById('usma-youtube-link') as HTMLAnchorElement;
  const btnCloseTop = document.getElementById('btn-close-usma') as HTMLButtonElement;
  const btnCloseBottom = document.getElementById('btn-modal-close') as HTMLButtonElement;
  const btnRelight = document.getElementById('btn-modal-relight') as HTMLButtonElement;

  let activeIndex = 0;
  let openState = false;

  const renderPlaylist = () => {
    playlistEl.innerHTML = '';
    USMA_TRACKS.forEach((track, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = idx === activeIndex ? 'track-item active' : 'track-item';
      btn.innerHTML = `
        <span class="track-num">${String(idx + 1).padStart(2, '0')}</span>
        <span class="track-info">
          <span class="track-name"></span>
          <span class="track-sub"></span>
        </span>
      `;
      const nameSpan = btn.querySelector('.track-name') as HTMLSpanElement;
      const subSpan = btn.querySelector('.track-sub') as HTMLSpanElement;
      nameSpan.textContent = track.title;
      subSpan.textContent = track.subtitle;

      btn.addEventListener('click', () => {
        loadTrack(idx);
      });
      playlistEl.appendChild(btn);
    });
  };

  const loadTrack = (index: number) => {
    activeIndex = Math.max(0, Math.min(USMA_TRACKS.length - 1, index));
    const track = USMA_TRACKS[activeIndex];

    trackTitleEl.textContent = `${track.artist} — ${track.title}`;
    trackMetaEl.textContent = track.subtitle;
    youtubeLinkEl.href = `https://www.youtube.com/watch?v=${track.id}`;

    // Set YouTube HQ cover poster behind the iframe while buffering so the stage never shows an empty void
    playerSlot.style.backgroundImage = `linear-gradient(rgba(11,12,10,0.45), rgba(11,12,10,0.65)), url(https://i.ytimg.com/vi/${track.id}/hqdefault.jpg)`;
    playerSlot.style.backgroundSize = 'cover';
    playerSlot.style.backgroundPosition = 'center';

    // Build fresh iframe with autoplay & strict referrer policy for reliable YouTube embedding
    playerSlot.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.className = 'usma-iframe';
    iframe.src = `https://www.youtube.com/embed/${track.id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
    iframe.title = `${track.artist} — ${track.title}`;
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    playerSlot.appendChild(iframe);

    renderPlaylist();
  };

  const open = (trackIndex?: number) => {
    openState = true;
    modalEl.classList.remove('hidden');
    loadTrack(trackIndex ?? activeIndex);
  };

  const close = () => {
    openState = false;
    modalEl.classList.add('hidden');
    // Unmount iframe when closing so audio stops cleanly
    playerSlot.innerHTML = '';
  };

  btnCloseTop.addEventListener('click', close);
  btnCloseBottom.addEventListener('click', close);
  btnRelight.addEventListener('click', () => {
    close();
    onRelightRequested();
  });

  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) {
      close();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openState) {
      close();
    }
  });

  renderPlaylist();

  return {
    open,
    close,
    isOpen: () => openState,
  };
}
