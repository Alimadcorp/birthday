const LOG_API = 'https://log.alimad.co/api';
const IMGBB_KEY = '0035f07969ad0ac29ef2ddb2829f12a9c034e4a7ee';
const LIVE_EMBED_URL = 'https://live.alimad.co/embed?id=birthdaymad&app=birthdaymad';

let currentChannel = 'birthdaymad:public';
let cropper = null;
let cropResult = '';
let countdownInterval = null;

// --- Date & Formatting Helpers ---

function formatDate2str(ddMmYyyy) {
  const [day, month, year] = ddMmYyyy.split('-').map(Number);
  const suffix = (d) => {
    if (d >= 11 && d <= 13) return 'th';
    switch (d % 10) {
      case 1: return 'st';
      case 2: return 'nd';
      case 3: return 'rd';
      default: return 'th';
    }
  };
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return `${day}${suffix(day)} ${months[month - 1]}, ${year}`;
}

function getNextOccurrence(yyyyMmDd) {
  const [, m, d] = yyyyMmDd.split('-').map(Number);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  let target = new Date(now.getFullYear(), m - 1, d);
  if (target < todayStart) {
    target = new Date(now.getFullYear() + 1, m - 1, d);
  }
  const diffDays = Math.round((target - todayStart) / (1000 * 60 * 60 * 24));
  return { target, diffDays };
}

function escapeHtml(str = '') {
  return str.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function renderCard(entry, badgeText = '') {
  const displayDate = formatDate2str(entry.birthday.split('-').reverse().join('-'));
  const fullName = `${escapeHtml(entry.name)} ${escapeHtml(entry.fatherName || '')}`.trim();
  const badge = badgeText
    ? `<span style="display:inline-block;background:#27ae60;color:#fff;padding:2px 8px;border-radius:12px;font-size:11px;margin-bottom:8px;">${badgeText}</span><br>`
    : '';

  return `
    <div class="birthday-card">
      ${badge}
      <img src="${escapeHtml(entry.imageUrl)}" alt="Profile Image">
      <p><strong>${fullName}</strong></p>
      <p>${escapeHtml(entry.bio)}</p>
      <p class="bdate">${displayDate}</p>
    </div>
  `;
}

// --- Dynamic UI Injection (Live Widget, Timer, Next Week) ---

function injectExtraUI() {
  const main = document.getElementById('main-content');
  const h1 = main.querySelector('h1');

  // 1. Live Counter Embed + Countdown Banner
  if (!document.getElementById('live-and-timer-bar')) {
    const bar = document.createElement('div');
    bar.id = 'live-and-timer-bar';
    bar.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px;margin:10px auto 20px;max-width:450px;';
    bar.innerHTML = `
      <iframe src="${LIVE_EMBED_URL}" style="border:none;height:36px;width:220px;border-radius:8px;background:#1e1e1e;" title="Live Users"></iframe>
      <div id="birthday-countdown" style="display:none;background:#1e1e1e;border:1px solid #333;padding:12px 18px;border-radius:10px;width:100%;">
        <div id="countdown-label" style="font-size:13px;color:#aaa;margin-bottom:4px;"></div>
        <div id="countdown-clock" style="font-size:22px;font-weight:bold;color:#27ae60;font-family:monospace;"></div>
      </div>
    `;
    h1.insertAdjacentElement('afterend', bar);
  }

  // 2. Upcoming Birthdays (Next 7 Days) Section
  if (!document.getElementById('upcoming-birthdays')) {
    const tomorrowDiv = document.getElementById('tomorrow-birthdays');
    const heading = document.createElement('h2');
    heading.textContent = 'Upcoming (Next 7 Days)';
    const upcomingDiv = document.createElement('div');
    upcomingDiv.id = 'upcoming-birthdays';
    upcomingDiv.textContent = 'Loading...';

    tomorrowDiv.insertAdjacentElement('afterend', heading);
    heading.insertAdjacentElement('afterend', upcomingDiv);
  }
}

function startCountdown(upcomingEntries) {
  if (countdownInterval) clearInterval(countdownInterval);
  const box = document.getElementById('birthday-countdown');
  const labelEl = document.getElementById('countdown-label');
  const clockEl = document.getElementById('countdown-clock');

  // Find the closest future birthday (diffDays >= 1)
  const future = upcomingEntries
    .filter((e) => e.diffDays >= 1)
    .sort((a, b) => a.target - b.target);

  if (!future.length) {
    box.style.display = 'none';
    return;
  }

  const next = future[0];
  box.style.display = 'block';
  labelEl.textContent = `Next Birthday: ${next.name} (${next.diffDays === 1 ? 'Tomorrow' : `in ${next.diffDays} days`})`;

  const tick = () => {
    const diff = next.target - new Date();
    if (diff <= 0) {
      clockEl.textContent = '🎉 Happening Now!';
      clearInterval(countdownInterval);
      return;
    }
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hrs = String(Math.floor((diff / (1000 * 60 * 60)) % 24)).padStart(2, '0');
    const mins = String(Math.floor((diff / (1000 * 60)) % 60)).padStart(2, '0');
    const secs = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');
    clockEl.textContent = days > 0 ? `${days}d ${hrs}h ${mins}m ${secs}s` : `${hrs}:${mins}:${secs}`;
  };

  tick();
  countdownInterval = setInterval(tick, 1000);
}

// --- LogMad API Integration ---

async function pushToLogMad(channel, payloadObj) {
  const params = new URLSearchParams({
    channel,
    text: JSON.stringify(payloadObj),
    status: 'OK'
  });
  const res = await fetch(`${LOG_API}/log?${params.toString()}`);
  const data = await res.json();
  if (data.status !== 1) throw new Error('LogMad write failed');
  return data;
}

async function pullFromLogMad(channel) {
  const params = new URLSearchParams({ channel });
  const res = await fetch(`${LOG_API}/pull?${params.toString()}`);
  const data = await res.json();
  if (data.status !== 'success' || !Array.isArray(data.logs)) return [];

  const parsed = [];
  for (const log of data.logs) {
    try {
      const item = JSON.parse(log.text);
      if (item && item.name && item.birthday) {
        parsed.push(item);
      }
    } catch {
      // Ignore malformed/non-JSON log entries in channel
    }
  }
  return parsed;
}

// --- Load & Render Birthdays ---

async function loadBirthdays() {
  injectExtraUI();

  const todayEl = document.getElementById('today-birthdays');
  const tomorrowEl = document.getElementById('tomorrow-birthdays');
  const upcomingEl = document.getElementById('upcoming-birthdays');

  todayEl.innerHTML = 'Loading...';
  tomorrowEl.innerHTML = 'Loading...';
  upcomingEl.innerHTML = 'Loading...';

  try {
    const entries = await pullFromLogMad(currentChannel);
    const enriched = entries.map((e) => ({
      ...e,
      ...getNextOccurrence(e.birthday)
    }));

    const todayList = enriched.filter((e) => e.diffDays === 0);
    const tomorrowList = enriched.filter((e) => e.diffDays === 1);
    const nextWeekList = enriched
      .filter((e) => e.diffDays >= 2 && e.diffDays <= 7)
      .sort((a, b) => a.diffDays - b.diffDays);

    todayEl.innerHTML = todayList.length
      ? todayList.map((e) => renderCard(e, '🎂 Today!')).join('')
      : '<p>No birthdays today</p>';

    tomorrowEl.innerHTML = tomorrowList.length
      ? tomorrowList.map((e) => renderCard(e, 'Tomorrow')).join('')
      : '<p>No birthdays tomorrow</p>';

    upcomingEl.innerHTML = nextWeekList.length
      ? nextWeekList.map((e) => renderCard(e, `In ${e.diffDays} days`)).join('')
      : '<p>No birthdays coming up in the next 7 days</p>';

    // Pass all entries within the next 7 days (including tomorrow) to the timer
    startCountdown(enriched.filter((e) => e.diffDays >= 1 && e.diffDays <= 7));
  } catch (err) {
    console.error('Error loading birthdays:', err);
    todayEl.innerHTML = '<p>Failed to load birthdays.</p>';
    tomorrowEl.innerHTML = '';
    upcomingEl.innerHTML = '';
  }

  document.getElementById('ad-container').style.display = 'flex';
  loadAd();
}

async function loadAd() {
  const adContainer = document.getElementById('ad-container');
  adContainer.innerHTML = 'Loading ad...';
  try {
    const res = await fetch(`${LOG_API}/pull?channel=birthdaymad:ad`);
    const data = await res.json();
    const lastLog = data.logs?.[data.logs.length - 1]?.text?.trim();
    if (lastLog) {
      adContainer.innerHTML = lastLog;
    } else {
      adContainer.innerHTML = '<p>No ad available.</p>';
    }
  } catch {
    adContainer.innerHTML = '<p>No ad available.</p>';
  }
}

// --- Image Upload & Cropper ---

async function uploadToImgBB(base64DataUrl) {
  const formData = new FormData();
  formData.append('image', base64DataUrl.split(',')[1]);
  try {
    const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_KEY}`, {
      method: 'POST',
      body: formData
    });
    const json = await res.json();
    return json.success ? json.data.url : null;
  } catch (err) {
    console.error('Upload failed:', err);
    return null;
  }
}

function handleImageUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    const imgEl = document.getElementById('cropper-image');
    imgEl.onload = () => {
      document.getElementById('cropper-modal').style.display = 'block';
      if (cropper) cropper.destroy();
      cropper = new Cropper(imgEl, {
        aspectRatio: 1,
        viewMode: 3,
        autoCropArea: 1,
        ready() {
          const minDim = Math.min(this.containerData.width, this.containerData.height);
          this.cropBoxData = { width: minDim, height: minDim };
        }
      });
      cropper.setDragMode('move');
    };
    imgEl.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function confirmCrop(e) {
  if (e) e.preventDefault();
  if (!cropper) return;
  const canvas = cropper.getCroppedCanvas({ width: 512, height: 512, fillColor: '#fff' });
  cropResult = canvas.toDataURL('image/jpeg', 0.9);
  document.getElementById('cropper-modal').style.display = 'none';
}

// --- Form Submission ---

async function submitBirthday(e) {
  e.preventDefault();

  const name = document.getElementById('name').value.trim();
  const fatherName = document.getElementById('father-name').value.trim();
  const birthday = document.getElementById('birthday').value;
  const bio = document.getElementById('bio').value.trim();

  if (!name || !birthday || !bio) {
    alert('Please fill out all the required fields!');
    return;
  }
  if (!cropResult) {
    alert('Please upload one image!');
    return;
  }

  const submitBtn = e.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Uploading...';

  try {
    const imageUrl = await uploadToImgBB(cropResult);
    if (!imageUrl) {
      alert('Image upload failed. Please try again.');
      return;
    }

    const entry = { name, fatherName, bio, birthday, imageUrl };
    document.getElementById('pre-birthdays').innerHTML =
      `<h2>Preview</h2><p>This is what your card may look like on your birthday</p>${renderCard(entry)}`;

    await pushToLogMad(currentChannel, entry);

    alert('Birthday submitted!');
    document.getElementById('birthday-popup').style.display = 'none';
    document.getElementById('birthday-form').reset();
    cropResult = '';
    await loadBirthdays();
  } catch (err) {
    console.error('Error submitting birthday:', err);
    alert('Failed to submit birthday.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit';
  }
}

// --- Event Listeners ---

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const codeFromUrl = params.get('referrer') || params.get('code') || '';
  document.getElementById('password-input').value = codeFromUrl;

  document.getElementById('password-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = document.getElementById('password-input').value.trim().toLowerCase();
    currentChannel = code ? `birthdaymad:${code}` : 'birthdaymad:public';

    document.getElementById('password-screen').style.display = 'none';
    document.getElementById('main-content').style.display = 'block';
    loadBirthdays();
  });

  document.getElementById('add-birthday-btn').addEventListener('click', () => {
    document.getElementById('birthday-popup').style.display = 'flex';
  });

  document.getElementById('close-popup').addEventListener('click', () => {
    document.getElementById('birthday-popup').style.display = 'none';
  });

  document.getElementById('birthday-form').addEventListener('submit', submitBirthday);
  document.getElementById('image').addEventListener('change', handleImageUpload);
  document.getElementById('submit-crop-btn').addEventListener('click', confirmCrop);
  document.getElementById('close-crop-btn').addEventListener('click', () => {
    document.getElementById('cropper-modal').style.display = 'none';
  });
});
