const API = 'https://api.alimad.co/birthday'
const PING = 'https://live.alimad.co/ping?app=birthdaymad'
const IMGBB = '5c5a088bf7baeb1743768ecf6274d163'
const DEFAULT_IMG =
  'https://img.itch.zone/aW1nLzE5NzkzNDEyLmpwZWc=/original/ACaNx8.jpeg'

let group = 'public'
let cropper = null
let imgData = ''
let tickTimer = null

const $ = id => document.getElementById(id)
const esc = (s = '') =>
  s.replace(
    /[&<>"']/g,
    c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        c
      ])
  )

document.querySelectorAll('.app-title').forEach(el => {
  el.innerHTML = [...el.textContent].map(c => `<span>${c}</span>`).join('')
})

async function pingLive () {
  try {
    const res = await fetch(PING)
    const n = parseInt(await res.text(), 10) || 0
    document.querySelectorAll('.app-title').forEach(el => {
      el.title = `${n} online`
      ;[...el.children].forEach((s, i) => s.classList.toggle('on', i < n))
    })
  } catch {}
}

pingLive()
setInterval(pingLive, 15000)

function fmtDate (iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const suf =
    d >= 11 && d <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][d % 10] || 'th'
  const mon = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec'
  ][m - 1]
  return `${d}${suf} ${mon}, ${y}`
}

function card (u, tag = '') {
  const full = `${esc(u.name)} ${esc(u.last || '')}`.trim()
  const badge = tag ? `<span class="badge">${esc(tag)}</span>` : ''
  return `
    <div class="card">
      <img src="${esc(u.img || DEFAULT_IMG)}" alt="">
      <div class="card-info">
        <div class="card-name">${full}</div>
        <div class="card-bio">${esc(u.bio)}</div>
        <div class="card-meta">${badge}<span class="bdate">${fmtDate(
    u.bday
  )}</span></div>
      </div>
    </div>
  `
}

function startTimer (list) {
  clearInterval(tickTimer)
  const box = $('timer-box')
  const next = list.find(u => u.days >= 1)
  if (!next) {
    box.style.display = 'none'
    return
  }

  box.style.display = 'block'
  $('timer-lbl').textContent = `Next: ${next.name} (${
    next.days === 1 ? 'Tomorrow' : `in ${next.days}d`
  })`

  const update = () => {
    const ms = new Date(next.nextTs) - Date.now()
    if (ms <= 0) {
      $('timer-val').textContent = 'Happening Now!'
      clearInterval(tickTimer)
      return
    }
    const d = Math.floor(ms / 86400000)
    const h = String(Math.floor((ms / 3600000) % 24)).padStart(2, '0')
    const m = String(Math.floor((ms / 60000) % 60)).padStart(2, '0')
    const s = String(Math.floor((ms / 1000) % 60)).padStart(2, '0')
    $('timer-val').textContent =
      d > 0 ? `${d}d ${h}h ${m}m ${s}s` : `${h}:${m}:${s}`
  }

  update()
  tickTimer = setInterval(update, 1000)
}

async function load () {
  $('today-list').innerHTML = '<div class="empty">Loading...</div>'
  $('tomorrow-list').innerHTML = '<div class="empty">Loading...</div>'
  $('week-list').innerHTML = '<div class="empty">Loading...</div>'

  try {
    const res = await fetch(`${API}/${encodeURIComponent(group)}`);
    const txt = await res.text();
    const data = txt ? JSON.parse(txt) : {};
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);

    const list = data.list || []
    const today = list.filter(u => u.days === 0)
    const tmrw = list.filter(u => u.days === 1)
    const week = list.filter(u => u.days >= 2 && u.days <= 7)

    $('group-c').innerHTML = data.total;
    $('today-list').innerHTML = today.length
      ? today.map(u => card(u, 'Today')).join('')
      : '<div class="empty">None today</div>'
    $('tomorrow-list').innerHTML = tmrw.length
      ? tmrw.map(u => card(u, 'Tomorrow')).join('')
      : '<div class="empty">None tomorrow</div>'
    $('week-list').innerHTML = week.length
      ? week.map(u => card(u, `In ${u.days}d`)).join('')
      : '<div class="empty">None in the next 7 days</div>'

    startTimer(list)
    if (data.ad) {
      $('ad-box').style.display = 'flex'
      $('ad-box').textContent = data.ad
    }
  } catch {
    $('today-list').innerHTML = '<div class="empty">Failed to load</div>'
    $('tomorrow-list').innerHTML = ''
    $('week-list').innerHTML = ''
  }
}

function enterGroup (raw) {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
  group = clean || 'public'
  $('group-tag').textContent = group

  const url = new URL(location.href)
  url.search = clean ? `?${clean}` : ''
  history.replaceState(null, '', url)

  $('gate').style.display = 'none'
  $('app').style.display = 'block'
  load()
}

async function uploadImg (b64) {
  const fd = new FormData()
  fd.append('image', b64.split(',')[1])
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB}`, {
    method: 'POST',
    body: fd
  })
  const json = await res.json()
  return json.success ? json.data.url : null
}

$('f-img').addEventListener('change', e => {
  const file = e.target.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = ev => {
    const img = $('crop-img')
    $('crop-modal').style.display = 'flex'
    img.onload = () => {
      if (cropper) cropper.destroy()
      const CropperClass = window.Cropper?.default || window.Cropper
      cropper = new CropperClass(img, {
        aspectRatio: 1,
        viewMode: 1,
        dragMode: 'move',
        autoCropArea: 0.9
      })
    }
    img.src = ev.target.result
  }
  reader.readAsDataURL(file)
})

$('crop-ok').addEventListener('click', () => {
  if (!cropper) return
  imgData = cropper
    .getCroppedCanvas({ width: 512, height: 512, fillColor: '#1b1d22' })
    .toDataURL('image/jpeg', 0.88)
  $('crop-modal').style.display = 'none'
})

$('crop-no').addEventListener('click', () => {
  $('crop-modal').style.display = 'none'
  $('f-img').value = ''
  imgData = ''
})

$('add-form').addEventListener('submit', async e => {
  e.preventDefault()

  const btn = $('save-btn')
  btn.disabled = true
  btn.textContent = 'Saving...'

  try {
    const img = imgData ? await uploadImg(imgData) : DEFAULT_IMG
    if (!img) throw new Error('Image upload failed')

    const body = {
      name: $('f-name').value.trim(),
      last: $('f-last').value.trim(),
      bday: $('f-date').value,
      bio: $('f-bio').value.trim(),
      img
    }

    const res = await fetch(`${API}/${encodeURIComponent(group)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const out = await res.json()
    if (!out.ok) throw new Error(out.error || 'Save failed')

    $('preview-box').innerHTML = `<h2>Your Card</h2>${card(body, 'Saved')}`
    $('add-modal').style.display = 'none'
    $('add-form').reset()
    imgData = ''
    await load()
  } catch (err) {
    alert(err.message)
  } finally {
    btn.disabled = false
    btn.textContent = 'Save'
  }
})

$('gate-form').addEventListener('submit', e => {
  e.preventDefault()
  enterGroup($('group-in').value)
})

$('switch-btn').addEventListener('click', () => {
  $('group-in').value = group === 'public' ? '' : group
  $('gate').style.display = 'flex'
})

$('fab').addEventListener(
  'click',
  () => ($('add-modal').style.display = 'flex')
)
$('cancel-btn').addEventListener(
  'click',
  () => ($('add-modal').style.display = 'none')
)

const rawQuery = decodeURIComponent(location.search.slice(1)).split('&')[0]
const autoGroup = rawQuery.includes('=')
  ? new URLSearchParams(location.search).get('group') || ''
  : rawQuery
if (autoGroup) {
  enterGroup(autoGroup)
}
