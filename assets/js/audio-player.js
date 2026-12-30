/**
 * PULYAEV Audio — deferred player.
 * Play/pause, skip, seek, speed.
 * Falls back to native <audio controls> without JavaScript.
 */
(function () {
  'use strict';

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var total = Math.floor(sec);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var mm = m < 10 ? '0' + m : String(m);
    var ss = s < 10 ? '0' + s : String(s);
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  function initPlayer(root) {
    var audio = root.querySelector('.audio-player__native');
    var controls = root.querySelector('.audio-player__controls');
    if (!audio || !controls) return;

    var playBtn = root.querySelector('[data-ap-play]');
    var playLabel = root.querySelector('[data-ap-play-label]');
    var iconPlay = root.querySelector('.ap-icon-play');
    var iconPause = root.querySelector('.ap-icon-pause');
    var rewindBtn = root.querySelector('[data-ap-rewind]');
    var forwardBtn = root.querySelector('[data-ap-forward]');
    var seek = root.querySelector('[data-ap-seek]');
    var currentEl = root.querySelector('[data-ap-current]');
    var totalEl = root.querySelector('[data-ap-total]');
    var speedSelect = root.querySelector('[data-ap-speed]');
    var statusEl = root.querySelector('[data-ap-status]');

    var knownDuration = Number(root.getAttribute('data-audio-duration')) || 0;
    var labelPlay = root.getAttribute('data-label-play') || 'Play';
    var labelPause = root.getAttribute('data-label-pause') || 'Pause';
    var statusLoading = root.getAttribute('data-status-loading') || 'Loading…';
    var statusError = root.getAttribute('data-status-error') || 'Error';

    audio.removeAttribute('controls');
    audio.setAttribute('hidden', '');
    controls.removeAttribute('hidden');
    root.classList.add('audio-player--enhanced');

    var pendingSeek = null;
    var isScrubbing = false;

    function getDuration() {
      return isFinite(audio.duration) && audio.duration > 0 ? audio.duration : knownDuration;
    }

    function updateProgressUI(timeSec) {
      var dur = getDuration();
      var clamped = dur > 0 ? Math.min(Math.max(0, timeSec), dur) : Math.max(0, timeSec);
      var pct = dur > 0 ? (clamped / dur) * 100 : 0;
      seek.max = String(Math.max(1, Math.round(dur)));
      seek.value = String(Math.floor(clamped));
      seek.style.setProperty('--ap-progress', pct.toFixed(2) + '%');
      var curText = formatTime(clamped);
      var totText = formatTime(dur);
      currentEl.textContent = curText;
      totalEl.textContent = totText;
      seek.setAttribute('aria-valuetext', curText + ' / ' + totText);
    }

    function updatePlayState(playing) {
      if (playing) {
        iconPlay.setAttribute('hidden', '');
        iconPause.removeAttribute('hidden');
        playLabel.textContent = labelPause;
        playBtn.setAttribute('aria-pressed', 'true');
      } else {
        iconPlay.removeAttribute('hidden');
        iconPause.setAttribute('hidden', '');
        playLabel.textContent = labelPlay;
        playBtn.setAttribute('aria-pressed', 'false');
      }
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      }
    }

    function updateMediaSessionPosition() {
      if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
      var dur = getDuration();
      if (!dur || !isFinite(dur)) return;
      try {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime || 0, dur),
        });
      } catch (_) {}
    }

    function setupMediaSession() {
      if (!('mediaSession' in navigator)) return;
      var cover = root.getAttribute('data-audio-cover') || '';
      var absCover = cover ? new URL(cover, window.location.origin).href : '';
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: root.getAttribute('data-audio-title') || document.title,
          artist: root.getAttribute('data-audio-artist') || 'Anton Pulyaev',
          album: root.getAttribute('data-audio-album') || 'PULYAEV.PRO Audio',
          artwork: absCover ? [{ src: absCover, sizes: '1400x1400', type: 'image/png' }] : [],
        });
        navigator.mediaSession.setActionHandler('play', function () { startPlayback(); });
        navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
        navigator.mediaSession.setActionHandler('seekbackward', function (d) {
          seekBy(-(d && d.seekOffset ? d.seekOffset : 15));
        });
        navigator.mediaSession.setActionHandler('seekforward', function (d) {
          seekBy(d && d.seekOffset ? d.seekOffset : 30);
        });
        navigator.mediaSession.setActionHandler('seekto', function (d) {
          if (d && typeof d.seekTime === 'number') seekTo(d.seekTime);
        });
      } catch (_) {}
    }

    function applyRate(val) {
      var num = Number(val);
      if (!isFinite(num) || num < 0.75 || num > 2) num = 1;
      audio.playbackRate = num;
      speedSelect.value = String(num);
      updateMediaSessionPosition();
    }

    function seekTo(targetSec) {
      var dur = getDuration();
      var clamped = dur > 0 ? Math.min(Math.max(0, targetSec), dur) : Math.max(0, targetSec);
      if (audio.readyState >= 1) {
        audio.currentTime = clamped;
        pendingSeek = null;
      } else {
        pendingSeek = clamped;
      }
      updateProgressUI(clamped);
      updateMediaSessionPosition();
    }

    function seekBy(deltaSec) {
      var base = pendingSeek !== null && audio.readyState < 1 ? pendingSeek : (audio.currentTime || 0);
      seekTo(base + deltaSec);
    }

    function startPlayback() {
      setupMediaSession();
      if (audio.readyState < 2) {
        statusEl.textContent = statusLoading;
      }
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          statusEl.textContent = statusError;
          updatePlayState(false);
        });
      }
    }

    updateProgressUI(0);
    updatePlayState(false);

    playBtn.addEventListener('click', function () {
      if (audio.paused) {
        startPlayback();
      } else {
        audio.pause();
      }
    });

    rewindBtn.addEventListener('click', function () { seekBy(-15); });
    forwardBtn.addEventListener('click', function () { seekBy(30); });

    speedSelect.addEventListener('change', function () {
      applyRate(speedSelect.value);
    });

    seek.addEventListener('input', function () {
      isScrubbing = true;
      updateProgressUI(Number(seek.value));
    });

    seek.addEventListener('change', function () {
      isScrubbing = false;
      seekTo(Number(seek.value));
    });

    audio.addEventListener('loadedmetadata', function () {
      if (isFinite(audio.duration) && audio.duration > 0) {
        knownDuration = audio.duration;
      }
      applyRate(speedSelect.value);
      if (pendingSeek !== null) {
        audio.currentTime = Math.min(pendingSeek, knownDuration || pendingSeek);
        pendingSeek = null;
      }
      updateProgressUI(audio.currentTime || 0);
      updateMediaSessionPosition();
    });

    audio.addEventListener('playing', function () {
      statusEl.textContent = '';
      updatePlayState(true);
      updateMediaSessionPosition();
    });

    audio.addEventListener('waiting', function () {
      statusEl.textContent = statusLoading;
    });

    audio.addEventListener('pause', function () {
      updatePlayState(false);
    });

    audio.addEventListener('timeupdate', function () {
      if (!isScrubbing) {
        updateProgressUI(audio.currentTime || 0);
      }
    });

    audio.addEventListener('ended', function () {
      updatePlayState(false);
      updateProgressUI(0);
    });

    audio.addEventListener('error', function () {
      statusEl.textContent = statusError;
      updatePlayState(false);
    });
  }

  var players = document.querySelectorAll('[data-audio-player]');
  for (var i = 0; i < players.length; i++) {
    initPlayer(players[i]);
  }
})();
