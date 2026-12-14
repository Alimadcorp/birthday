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
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec'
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

// Hardcoded sequence of only the visual properties that actually change layout/appearance
function buildGateCallbacks () {
  const form = $('gate-form')
  const title = form.querySelector('h1')
  const desc = form.querySelector('p')
  const input = $('group-in')
  const btn = form.querySelector('button')

  const targets = [form, title, desc, input, btn]
  const rawProps = [
    [form, { background: 'unset', border: 'unset', borderRadius: 'unset', padding: 'unset', maxWidth: 'unset', width: 'unset', gap: 'unset' }],
    [title, { fontFamily: 'unset', fontSize: 'unset', margin: 'unset' }],
    [desc, { color: 'unset', fontSize: 'unset' }],
    [input, { background: 'unset', color: 'unset', border: 'unset', borderRadius: 'unset', padding: 'unset', width: 'unset', fontSize: 'unset' }],
    [btn, { background: 'unset', color: 'unset', border: 'unset', borderRadius: 'unset', padding: 'unset', fontWeight: 'unset', fontSize: 'unset' }]
  ]

  for (const [el, styles] of rawProps) Object.assign(el.style, styles)
  for (const el of targets) el.style.display = 'none'

  return [
    () => { form.style.display = 'flex' },
    () => { form.style.background = '' },
    () => { form.style.border = '' },
    () => { form.style.borderRadius = '' },
    () => { form.style.padding = '' },
    () => { form.style.width = ''; form.style.maxWidth = '' },
    () => { form.style.gap = '' },

    () => { title.style.display = '' },
    () => { title.style.fontFamily = '' },
    () => { title.style.fontSize = '' },
    () => { title.style.margin = '' },

    () => { desc.style.display = '' },
    () => { desc.style.color = '' },
    () => { desc.style.fontSize = '' },

    () => { input.style.display = '' },
    () => { input.style.width = ''; input.style.fontSize = '' },
    () => { input.style.background = ''; input.style.color = '' },
    () => { input.style.border = '' },
    () => { input.style.borderRadius = '' },
    () => { input.style.padding = '' },

    () => { btn.style.display = '' },
    () => { btn.style.fontSize = ''; btn.style.fontWeight = '' },
    () => { btn.style.background = ''; btn.style.color = '' },
    () => { btn.style.border = '' },
    () => { btn.style.borderRadius = '' },
    () => { btn.style.padding = '' }
  ]
}

function buildAppCallbacks () {
  const topBar = $('top-bar')
  const pill = topBar.querySelector('.group-pill')
  const switchBtn = $('switch-btn')
  const title = $('main-title')
  const timerBox = $('timer-box')
  const hasTimer = timerBox.style.display !== 'none' && $('timer-val').textContent.trim()
  const previewBox = $('preview-box')
  const hasPreview = previewBox.innerHTML.trim().length > 0

  const sections = [
    [$('h-today'), $('today-list')],
    [$('h-tomorrow'), $('tomorrow-list')],
    [$('h-week'), $('week-list')]
  ]

  const fab = $('fab')
  const footer = $('app-footer')
  const link = footer.querySelector('a')

  const callbacks = []

  // Strip & queue a block/pill element
  const queuePill = (el) => {
    Object.assign(el.style, {
      display: 'none',
      background: 'unset',
      color: 'unset',
      border: 'unset',
      borderRadius: 'unset',
      padding: 'unset',
      fontSize: 'unset',
      fontWeight: 'unset'
    })
    callbacks.push(() => { el.style.display = '' })
    callbacks.push(() => { el.style.background = ''; el.style.color = '' })
    callbacks.push(() => { el.style.border = '' })
    callbacks.push(() => { el.style.borderRadius = '' })
    callbacks.push(() => { el.style.padding = '' })
    callbacks.push(() => { el.style.fontSize = ''; el.style.fontWeight = '' })
  }

  // Strip & queue a heading (h2)
  const queueHeading = (h2) => {
    Object.assign(h2.style, {
      display: 'none',
      fontFamily: 'unset',
      fontSize: 'unset',
      margin: 'unset'
    })
    callbacks.push(() => { h2.style.display = '' })
    callbacks.push(() => { h2.style.fontFamily = '' })
    callbacks.push(() => { h2.style.fontSize = '' })
    callbacks.push(() => { h2.style.margin = '' })
  }

  // Strip & queue .empty or .card items inside a list
  const queueListItems = (container) => {
    for (const item of container.children) {
      if (item.classList.contains('empty')) {
        Object.assign(item.style, {
          display: 'none',
          background: 'unset',
          border: 'unset',
          borderRadius: 'unset',
          padding: 'unset',
          textAlign: 'unset',
          color: 'unset',
          fontSize: 'unset'
        })
        callbacks.push(() => { item.style.display = '' })
        callbacks.push(() => { item.style.background = '' })
        callbacks.push(() => { item.style.border = '' })
        callbacks.push(() => { item.style.borderRadius = '' })
        callbacks.push(() => { item.style.padding = '' })
        callbacks.push(() => { item.style.textAlign = ''; item.style.color = ''; item.style.fontSize = '' })
      } else if (item.classList.contains('card')) {
        const img = item.querySelector('img')
        const name = item.querySelector('.card-name')
        const bio = item.querySelector('.card-bio')
        const badge = item.querySelector('.badge')

        Object.assign(item.style, {
          display: 'none',
          background: 'unset',
          border: 'unset',
          borderRadius: 'unset',
          padding: 'unset',
          gap: 'unset'
        })
        if (img) Object.assign(img.style, { width: 'unset', height: 'unset', borderRadius: 'unset', border: 'unset' })
        if (name) Object.assign(name.style, { fontWeight: 'unset', fontSize: 'unset' })
        if (bio) Object.assign(bio.style, { fontSize: 'unset', color: 'unset' })
        if (badge) Object.assign(badge.style, { background: 'unset', color: 'unset', border: 'unset', borderRadius: 'unset', padding: 'unset', fontSize: 'unset' })

        callbacks.push(() => { item.style.display = '' })
        callbacks.push(() => { item.style.background = '' })
        callbacks.push(() => { item.style.border = '' })
        callbacks.push(() => { item.style.borderRadius = '' })
        callbacks.push(() => { item.style.padding = ''; item.style.gap = '' })
        if (img) {
          callbacks.push(() => { img.style.width = ''; img.style.height = '' })
          callbacks.push(() => { img.style.borderRadius = ''; img.style.border = '' })
        }
        if (name) callbacks.push(() => { name.style.fontWeight = ''; name.style.fontSize = '' })
        if (bio) callbacks.push(() => { bio.style.fontSize = ''; bio.style.color = '' })
        if (badge) callbacks.push(() => { badge.style.background = ''; badge.style.color = ''; badge.style.border = ''; badge.style.borderRadius = ''; badge.style.padding = ''; badge.style.fontSize = '' })
      }
    }
  }

  // 1. Top bar
  topBar.style.display = 'none'
  callbacks.push(() => { topBar.style.display = '' })
  queuePill(pill)
  queuePill(switchBtn)

  // 2. Main title
  Object.assign(title.style, { display: 'none', fontFamily: 'unset', fontSize: 'unset', margin: 'unset' })
  callbacks.push(() => { title.style.display = '' })
  callbacks.push(() => { title.style.fontFamily = '' })
  callbacks.push(() => { title.style.fontSize = '' })
  callbacks.push(() => { title.style.margin = '' })

  // 3. Timer box (if active)
  if (hasTimer) {
    Object.assign(timerBox.style, {
      display: 'none',
      background: 'unset',
      border: 'unset',
      borderRadius: 'unset',
      padding: 'unset',
      textAlign: 'unset'
    })
    callbacks.push(() => { timerBox.style.display = 'block' })
    callbacks.push(() => { timerBox.style.background = '' })
    callbacks.push(() => { timerBox.style.border = '' })
    callbacks.push(() => { timerBox.style.borderRadius = '' })
    callbacks.push(() => { timerBox.style.padding = ''; timerBox.style.textAlign = '' })
  }

  // 4. Preview box (if saved card exists)
  if (hasPreview) {
    const h2 = previewBox.querySelector('h2')
    if (h2) queueHeading(h2)
    queueListItems(previewBox)
  }

  // 5. Today, Tomorrow, Next 7 Days
  for (const [h2, list] of sections) {
    queueHeading(h2)
    queueListItems(list)
  }

  // 6. Floating action button
  Object.assign(fab.style, {
    display: 'none',
    position: 'static',
    background: 'unset',
    color: 'unset',
    border: 'unset',
    borderRadius: 'unset',
    padding: 'unset',
    fontWeight: 'unset'
  })
  callbacks.push(() => { fab.style.display = '' })
  callbacks.push(() => { fab.style.position = '' })
  callbacks.push(() => { fab.style.background = ''; fab.style.color = '' })
  callbacks.push(() => { fab.style.border = '' })
  callbacks.push(() => { fab.style.borderRadius = '' })
  callbacks.push(() => { fab.style.padding = ''; fab.style.fontWeight = '' })

  // 7. Footer
  Object.assign(footer.style, { display: 'none', marginTop: 'unset', color: 'unset' })
  Object.assign(link.style, { color: 'unset', textDecoration: 'unset' })
  callbacks.push(() => { footer.style.display = '' })
  callbacks.push(() => { footer.style.marginTop = ''; footer.style.color = '' })
  callbacks.push(() => { link.style.color = ''; link.style.textDecoration = '' })

  return callbacks
}

let revealCallbacks = []

async function runStaggeredLoad (mode = 'gate', stepDelayMs = 60) {
  revealCallbacks = mode === 'gate' ? buildGateCallbacks() : buildAppCallbacks()

  const cloak = $('boot-cloak')
  if (cloak) cloak.remove()

  for (const step of revealCallbacks) {
    step()
    await new Promise(r => setTimeout(r, stepDelayMs))
  }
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
  $('timer-lbl').textContent = `next: ${next.name} (${
    next.days === 1 ? 'tomorrow' : `in ${next.days}d`
  })`

  const update = () => {
    const ms = new Date(next.nextTs) - Date.now()
    if (ms <= 0) {
      $('timer-val').textContent = 'treat time \uD83D\uDE0B!'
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

async function load (animate = true) {
  $('today-list').innerHTML = '<div class="empty">loading...</div>'
  $('tomorrow-list').innerHTML = '<div class="empty">loading...</div>'
  $('week-list').innerHTML = '<div class="empty">loading...</div>'

  try {
    const res = await fetch(`${API}/${encodeURIComponent(group)}`)
    const txt = await res.text()
    const data = txt ? JSON.parse(txt) : {}
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`)

    const list = data.list || []
    const today = list.filter(u => u.days === 0)
    const tmrw = list.filter(u => u.days === 1)
    const week = list.filter(u => u.days >= 2 && u.days <= 7)

    $('group-c').innerHTML = data.total
    $('today-list').innerHTML = today.length
      ? today.map(u => card(u, 'today')).join('')
      : '<div class="empty">none today</div>'
    $('tomorrow-list').innerHTML = tmrw.length
      ? tmrw.map(u => card(u, 'tomorrow')).join('')
      : '<div class="empty">none tomorrow</div>'
    $('week-list').innerHTML = week.length
      ? week.map(u => card(u, `In ${u.days}d`)).join('')
      : '<div class="empty">none in the next 7 days</div>'

    startTimer(list)
    if (data.ad) {
      $('ad-box').style.display = 'flex'
      $('ad-box').textContent = data.ad
    }
  } catch {
    $('today-list').innerHTML = '<div class="empty">failed to load</div>'
    $('tomorrow-list').innerHTML = ''
    $('week-list').innerHTML = ''
  }

  $('app').style.visibility = ''
  if (animate) await runStaggeredLoad('app')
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
  $('app').style.visibility = 'hidden'
  load(true)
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
    const txt = await res.text()
    const out = txt ? JSON.parse(txt) : {}
    if (!res.ok || !out.ok) throw new Error(out.error || `HTTP ${res.status}`)

    $('preview-box').innerHTML = `<h2>Your Card</h2>${card(body, 'Saved')}`
    $('add-modal').style.display = 'none'
    $('add-form').reset()
    imgData = ''
    await load(false)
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
  runStaggeredLoad('gate')
})

$('fab').addEventListener(
  'click',
  () => ($('add-modal').style.display = 'flex')
)
$('cancel-btn').addEventListener(
  'click',
  () => ($('add-modal').style.display = 'none')
)

const start = () => {
  const rawQuery = decodeURIComponent(location.search.slice(1)).split('&')[0]
  const autoGroup = rawQuery.includes('=')
    ? new URLSearchParams(location.search).get('group') || ''
    : rawQuery
  if (autoGroup) {
    enterGroup(autoGroup)
  } else {
    runStaggeredLoad('gate')
  }
}

if (document.readyState === 'complete') {
  start()
} else {
  window.addEventListener('load', start, { once: true })
}
