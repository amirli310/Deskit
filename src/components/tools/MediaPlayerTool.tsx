import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Music,
  Video,
  Image as ImageIcon,
  Upload,
  Repeat,
  SkipForward,
  SkipBack,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';

interface MediaItem {
  id: string;
  name: string;
  type: 'video' | 'audio' | 'image';
  url: string;
}

export function MediaPlayerTool() {
  const [playlist, setPlaylist] = useState<MediaItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(1);
  const [loop, setLoop] = useState<boolean>(false);

  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentItem = playlist[currentIndex] ?? null;

  const handleFilesInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: MediaItem[] = [];
    Array.from(files).forEach((file) => {
      const url = URL.createObjectURL(file);
      let type: 'video' | 'audio' | 'image' = 'video';
      if (file.type.startsWith('audio/')) type = 'audio';
      else if (file.type.startsWith('image/')) type = 'image';
      else if (file.type.startsWith('video/')) type = 'video';

      newItems.push({
        id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type,
        url,
      });
    });

    setPlaylist((prev) => {
      const updated = [...prev, ...newItems];
      if (prev.length === 0 && updated.length > 0) {
        setCurrentIndex(0);
      }
      return updated;
    });
    e.target.value = '';
  };

  const togglePlay = () => {
    if (!currentItem || currentItem.type === 'image') return;
    const el = mediaRef.current as HTMLMediaElement | null;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      void el.play();
      setIsPlaying(true);
    }
  };

  const handleNext = () => {
    if (playlist.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % playlist.length);
    setIsPlaying(true);
  };

  const handlePrev = () => {
    if (playlist.length === 0) return;
    setCurrentIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
    setIsPlaying(true);
  };

  return (
    <div className="space-y-6">
      {playlist.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
          <Music className="w-10 h-10 mx-auto text-slate-400" />
          <div className="mt-4 space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Universal Media Player
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Play videos, music albums, and view image slideshows locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Add Media Files</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,audio/*,image/*"
            multiple
            onChange={handleFilesInput}
            className="hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Playlist Sidebar */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Playlist ({playlist.length})
              </h2>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Add more
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,audio/*,image/*"
                multiple
                onChange={handleFilesInput}
                className="hidden"
              />
            </div>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[400px] overflow-y-auto">
              {playlist.map((item, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <li key={item.id} className="py-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setIsPlaying(true);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {item.type === 'video' ? (
                        <Video className="w-4 h-4 shrink-0 text-indigo-600" />
                      ) : item.type === 'audio' ? (
                        <Music className="w-4 h-4 shrink-0 text-amber-500" />
                      ) : (
                        <ImageIcon className="w-4 h-4 shrink-0 text-emerald-500" />
                      )}
                      <span className="text-xs truncate">{item.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Player Stage */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                Now Playing: {currentItem?.name}
              </span>
              <span className="capitalize">{currentItem?.type}</span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-black flex items-center justify-center min-h-[420px] overflow-hidden">
              {currentItem?.type === 'video' ? (
                <video
                  ref={mediaRef as React.RefObject<HTMLVideoElement>}
                  src={currentItem.url}
                  autoPlay={isPlaying}
                  loop={loop}
                  muted={isMuted}
                  onEnded={handleNext}
                  className="max-h-[460px] w-auto object-contain"
                />
              ) : currentItem?.type === 'audio' ? (
                <div className="text-center space-y-4 p-8">
                  <div className="w-20 h-20 mx-auto rounded-2xl bg-indigo-600/20 text-indigo-500 flex items-center justify-center">
                    <Music className="w-10 h-10 animate-pulse" />
                  </div>
                  <div className="text-white font-medium text-sm">{currentItem.name}</div>
                  <audio
                    ref={mediaRef as React.RefObject<HTMLAudioElement>}
                    src={currentItem.url}
                    autoPlay={isPlaying}
                    loop={loop}
                    muted={isMuted}
                    onEnded={handleNext}
                  />
                </div>
              ) : (
                <img
                  src={currentItem?.url}
                  alt={currentItem?.name}
                  className="max-h-[460px] w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
              )}
            </div>

            {/* Playback Controls */}
            {currentItem?.type !== 'image' && (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="p-3 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setLoop(!loop)}
                    aria-label="Toggle loop"
                    className={`p-2 rounded-lg border ${
                      loop ? 'border-indigo-500 text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    } cursor-pointer`}
                  >
                    <Repeat className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsMuted(!isMuted)}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setVolume(val);
                        if (mediaRef.current) mediaRef.current.volume = val;
                      }}
                      className="w-20 accent-indigo-600 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
