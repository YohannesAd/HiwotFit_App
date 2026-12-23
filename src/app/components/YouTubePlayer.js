'use client';

import { useState } from 'react';
import Image from 'next/image';
import styles from '@/app/styles/YouTubePlayer.module.css';

export default function YouTubePlayer({ src, title }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const embedUrl = new URL(src);
  const videoId = embedUrl.pathname.split('/').pop();
  embedUrl.searchParams.set('playsinline', '1');
  embedUrl.searchParams.set('autoplay', '1');

  return (
    <div className={styles.player}>
      {isPlaying ? (
        <iframe
          className={styles.frame}
          src={embedUrl.toString()}
          title={title}
          width="640"
          height="360"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button
          className={styles.preview}
          type="button"
          aria-label={`Play ${title}`}
          onClick={() => setIsPlaying(true)}
        >
          <Image
            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 900px) 100vw, 640px"
            className={styles.thumbnail}
          />
          <span className={styles.previewTitle}>{title}</span>
          <span className={styles.playButton} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" focusable="false">
              <path d="M8 5v14l11-7z" fill="currentColor" />
            </svg>
          </span>
          <span className={styles.playLabel}>Play video</span>
        </button>
      )}
    </div>
  );
}
