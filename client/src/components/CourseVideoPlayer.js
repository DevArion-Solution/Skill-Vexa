"use client";

import { useRef, useState } from "react";
import { FiMaximize, FiPause, FiPlay, FiVolume2, FiVolumeX } from "react-icons/fi";

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export default function CourseVideoPlayer({ src, poster, disableDownload = false, onEnded, className = "" }) {
  const wrapperRef = useRef(null);
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackError, setPlaybackError] = useState("");

  async function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    setPlaybackError("");
    if (video.paused) {
      try {
        await video.play();
      } catch {
        setPlaybackError("The video could not be played. Please try again.");
      }
    } else {
      video.pause();
    }
  }

  function changeVolume(nextVolume) {
    const video = videoRef.current;
    if (!video) return;
    video.volume = nextVolume;
    video.muted = nextVolume === 0;
    setVolume(nextVolume);
    setMuted(nextVolume === 0);
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted && video.volume === 0) changeVolume(0.5);
  }

  async function toggleFullscreen() {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapper.requestFullscreen();
    } catch {
      setPlaybackError("Fullscreen mode is not available in this browser.");
    }
  }

  return (
    <div ref={wrapperRef} className={`relative flex flex-col overflow-hidden bg-[#0B1220] ${className}`}>
      <video
        ref={videoRef}
        key={src}
        src={src}
        poster={poster}
        controls={false}
        controlsList={disableDownload ? "nodownload" : undefined}
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onEnded={() => {
          setPlaying(false);
          onEnded?.();
        }}
        onError={() => setPlaybackError("The video could not be loaded. Please try again later.")}
        onContextMenu={disableDownload ? (event) => event.preventDefault() : undefined}
        className="min-h-0 w-full flex-1 object-contain"
      />
      <div className="flex shrink-0 items-center gap-2 bg-[#111827] px-3 py-2 text-white sm:gap-3 sm:px-4">
        <button type="button" onClick={togglePlayback} aria-label={playing ? "Pause video" : "Play video"} className="grid h-9 w-9 shrink-0 place-items-center rounded hover:bg-white/10">
          {playing ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
        </button>
        <span className="shrink-0 text-xs tabular-nums text-white/80">{formatTime(currentTime)}</span>
        <input
          type="range"
          min="0"
          max={duration || 0}
          step="0.1"
          value={Math.min(currentTime, duration || 0)}
          onChange={(event) => {
            const time = Number(event.target.value);
            if (videoRef.current) videoRef.current.currentTime = time;
            setCurrentTime(time);
          }}
          aria-label="Seek video"
          className="min-w-0 flex-1 accent-[#60A5FA]"
        />
        <span className="shrink-0 text-xs tabular-nums text-white/80">{formatTime(duration)}</span>
        <button type="button" onClick={toggleMute} aria-label={muted ? "Unmute video" : "Mute video"} className="grid h-9 w-9 shrink-0 place-items-center rounded hover:bg-white/10">
          {muted || volume === 0 ? <FiVolumeX aria-hidden="true" /> : <FiVolume2 aria-hidden="true" />}
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={muted ? 0 : volume}
          onChange={(event) => changeVolume(Number(event.target.value))}
          aria-label="Video volume"
          className="w-12 accent-[#60A5FA] sm:w-20"
        />
        <button type="button" onClick={toggleFullscreen} aria-label="Toggle fullscreen" className="grid h-9 w-9 shrink-0 place-items-center rounded hover:bg-white/10">
          <FiMaximize aria-hidden="true" />
        </button>
      </div>
      {playbackError ? <p role="alert" className="bg-[#111827] px-4 pb-2 text-xs text-red-300">{playbackError}</p> : null}
    </div>
  );
}
