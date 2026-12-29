/* =====================================================================
1. FIREBASE CONFIGURATION (PASTE YOUR KEYS HERE)
   ===================================================================== */
const firebaseConfig = {
    apiKey: "AIzaSyDDZFIH-4EkZ3vXvRvKkQPEOwzk1_MuxZ0",
  authDomain: "neas-pm-report-manager.firebaseapp.com",
  projectId: "neas-pm-report-manager",
  storageBucket: "neas-pm-report-manager.firebasestorage.app",
  messagingSenderId: "1015685833636",
  appId: "1:1015685833636:web:390c4486539e9c9e985731"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();
db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

/* =========================================================================
   COMPANY BRANDING, MASTER LISTS & GLOBAL STATE
   ========================================================================= */
const COMPANY_INFO = {
    name: 'New England Air Systems',
    address: '43 Krupp Drive, Williston, VT 05495',
    phone: '(802) 864-3800'
};

const STORAGE_USER_KEY = 'neas_pm_user_id';
window.currentUserProfile = null;

const MASTER_EQUIPMENT_TYPES = [
    'Package Unit',
    'Chiller',
    'Circulator Pump',
    'Cooling Tower',
    'Split System',
    'Reach-In Cooler/Freezer',
    'Unit Heater/Furnace',
    'Water Heater',
    'Exhaust Fan',
    'Fan Coil Unit',
    'Boiler',
    'Heat Pump',
    'HRU/ERU/MAU',
    'Ice Machine',
    'AHU',
    'Refrigeration Rack',
    'Radiant/Tube Heater',
    'Walk-In Cooler/Freezer',
    'BFP'
];

const MASTER_VISIT_TYPES = [
    'Visual',
    'Annual',
    'Heat',
    'Cool',
    'Spring Cooling Tower',
    'Fall Cooling Tower',
    'Refrigeration Diagnostic',
    'Refrigeration Walk-Thru',
    'Special'
];

const MASTER_VISIT_MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const MASTER_STATES = ['VT', 'NH', 'NY', 'MA'];

const MASTER_FILTER_TYPES = [
    'MERV 8',
    'MERV 11',
    'MERV 13',
    'MERV 15',
    'HEPA',
    'Special'
];

const MASTER_REFRIGERANTS = [
    'R-454B',
    'R-32',
    'R-410A',
    'R-22',
    'R-448A',
    'R-404A',
    'R-290',
    'R-744',
    'R-134A',
    'R-407C',
    'R-422B'
];

const MASTER_FUEL_SOURCES = [
    'Natural Gas',
    'Propane',
    'Fuel Oil',
    'Electric',
    'Hot Water/Glycol'
];

const TASK_COMPONENT_OPTIONS = ['', 'Outdoor', 'Indoor', 'Condenser', 'Evaporator'];

const DISPATCH_EMAIL = 'neairdispatch@neair.com';

function buildPartsRequestEmailPayload(pr, fallbackCc = '') {
    const flags = [];
    if (pr.redTagShutdownIssued) flags.push('RED TAG SHUTDOWN ISSUED');
    if (pr.redTagWarningIssued) flags.push('RED TAG WARNING ISSUED');
    if (pr.rushShippingApproved) flags.push('RUSH SHIPPING APPROVED');

    const subjectPrefixes = [];
    if (pr.redTagShutdownIssued || pr.redTagWarningIssued) subjectPrefixes.push('RED TAG');
    if (pr.rushShippingApproved) subjectPrefixes.push('URGENT');
    const prefixStr = subjectPrefixes.length ? `${subjectPrefixes.join(' - ')} - ` : '';

    const subject = `${prefixStr}Parts Request — ${pr.siteName || pr.siteKey || ''} — ${pr.equipmentTag || ''} (WO #${pr.woNumber || '—'})`;

    const partsLines = (pr.parts || []).map((p, idx) =>
        `${idx + 1}. ${p.description} | Qty: ${p.qty}${p.partNumber ? ` | Part #: ${p.partNumber}` : ''}`
    ).join('\n') || 'None listed';

    const failLines = (pr.failedTasks || []).map(f =>
        `- ${f.taskDescription || 'Failed Task'}${f.notes ? ': ' + f.notes : ''}`
    ).join('\n');

    const photosCount = Array.isArray(pr.photos) ? pr.photos.length : 0;

    const lines = [
        'PARTS REQUEST',
        flags.length ? `FLAGS: ${flags.join(' | ')}` : null,
        `Status: ${pr.status || 'Pending'}`,
        `Date Submitted: ${pr.dateSubmitted || formatDate(pr.createdAt)}`,
        `Technician: ${pr.techName || 'Technician'}`,
        `Original PM WO #: ${pr.woNumber || '—'}`,
        '',
        'SITE & CONTACT',
        `Site: ${pr.siteName || pr.siteKey || '—'}`,
        `Contact: ${pr.contactName || '—'} | ${pr.contactEmail || '—'} | ${pr.contactPhone || '—'}`,
        '',
        'EQUIPMENT',
        `Tag: ${pr.equipmentTag || '—'} (${pr.equipmentType || '—'})`,
        `Make / Model / Serial: ${pr.make || '—'} / ${pr.model || '—'} / ${pr.serial || '—'}`,
        '',
        'APPROVAL',
        `Type: ${pr.approvalType || '—'}`,
        pr.laborEstimate ? `Labor Estimate: ${pr.laborEstimate}` : null,
        '',
        'PARTS NEEDED',
        partsLines,
        '',
        `PHOTOS: ${photosCount > 0 ? `Yes (${photosCount} attached in Parts Queue)` : 'No'}`
    ];

    if (String(pr.comments || '').trim()) {
        lines.push('', 'ADDITIONAL COMMENTS', String(pr.comments).trim());
    }
    if (failLines) {
        lines.push('', 'FAILED PM TASK(S)', failLines);
    }

    const body = lines.filter(l => l !== null && l !== undefined).join('\n');
    const cc = String(pr.techEmail || fallbackCc || '').trim();
    return { to: DISPATCH_EMAIL, cc, subject, body };
}

function buildWoRequestEmailPayload(r, fallbackCc = '') {
    const subject = r.emailSubject || `New Work Order Request (${r.requestType || 'Repair Approved'}) — ${r.siteName || r.siteKey || ''} — ${r.equipmentTag || ''}`;
    const cc = String(r.techEmail || fallbackCc || '').trim();

    if (r.emailBody) {
        return { to: DISPATCH_EMAIL, cc, subject, body: r.emailBody };
    }

    const failLines = (r.failedTasks || []).map(f =>
        `- ${f.taskDescription || 'Failed Task'}${f.notes ? ': ' + f.notes : ''}`
    ).join('\n');

    const lines = [
        'NEW WORK ORDER REQUEST — REPAIR APPROVED',
        `Request Type: ${r.requestType || '—'}`,
        `Date: ${r.dateSubmitted || formatDate(r.createdAt)}`,
        `Technician: ${r.techName || 'Technician'}`,
        `Original PM WO #: ${r.woNumber || '—'}`,
        '',
        'SITE & CONTACT',
        `Site: ${r.siteName || r.siteKey || '—'}`,
        `Contact: ${r.contactName || '—'} | ${r.contactEmail || '—'} | ${r.contactPhone || '—'}`,
        '',
        'EQUIPMENT',
        `Tag: ${r.equipmentTag || '—'} (${r.equipmentType || '—'})`,
        `Make / Model / Serial: ${r.make || '—'} / ${r.model || '—'} / ${r.serial || '—'}`,
        '',
        'APPROVAL & SCOPE',
        `Approved By: ${r.approvedBy || '—'}`,
        `Customer PO #: ${r.customerPo || 'None provided'}`,
        `Scope / Repair Notes: ${r.scopeNotes || '—'}`
    ];

    if (failLines) {
        lines.push('', 'FAILED PM TASK(S)', failLines);
    }

    const body = lines.filter(l => l !== null && l !== undefined).join('\n');
    return { to: DISPATCH_EMAIL, cc, subject, body };
}

const FULL_MONTH_NAMES = {
    jan: 'January', feb: 'February', mar: 'March', apr: 'April',
    may: 'May', jun: 'June', jul: 'July', aug: 'August',
    sep: 'September', oct: 'October', nov: 'November', dec: 'December'
};

function getFullMonthName(monthOrDate) {
    if (!monthOrDate) return '';
    const raw = String(monthOrDate).trim();
    const abbr = raw.slice(0, 3).toLowerCase();
    if (FULL_MONTH_NAMES[abbr]) return FULL_MONTH_NAMES[abbr];
    const m = raw.match(/^\d{4}-(\d{2})-\d{2}/);
    if (m) {
        const idx = Number(m[1]) - 1;
        if (idx >= 0 && idx < 12) {
            return FULL_MONTH_NAMES[MASTER_VISIT_MONTHS[idx].toLowerCase()] || raw;
        }
    }
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', { month: 'long' });
    }
    return raw;
}

function formatTimeSince(isoString) {
    if (!isoString) return '';
    const ts = new Date(isoString).getTime();
    if (Number.isNaN(ts)) return '';
    const diffMs = Math.max(0, Date.now() - ts);
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) {
        const remMins = mins % 60;
        return hours < 6 && remMins > 0 ? `${hours}h ${remMins}m ago` : `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    if (days < 7 && remHours > 0) return `${days}d ${remHours}h ago`;
    return `${days}d ago`;
}

function formatEmailLogDateTime(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

function getWorkOrderSentTimestamp(wo) {
    if (!wo) return '';
    if (wo.sentToTechAt) return wo.sentToTechAt;
    const log = Array.isArray(wo.emailLog) ? wo.emailLog : [];
    const firstAssign = log.find(e => e && e.type === 'assignment' && e.sentAt);
    if (firstAssign) return firstAssign.sentAt;
    const anyEntry = log.find(e => e && e.sentAt);
    return anyEntry ? anyEntry.sentAt : '';
}

function formatRecipientNamesList(recipients) {
    const names = (recipients || []).map(r => String(r?.name || '').trim()).filter(Boolean);
    if (names.length === 0) return 'Technician';
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} & ${names[1]}`;
    return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

function buildWoSiteDisplayName(wo, site) {
    if (site) {
        const cust = String(site.Customer_Name || '').trim();
        const sName = String(site.Site_Name || '').trim();
        if (cust && sName && cust.toLowerCase() !== sName.toLowerCase()) return `${cust} — ${sName}`;
        return sName || cust || wo?.siteKey || '';
    }
    return wo?.siteKey || '';
}

function buildWoAssignmentEmailPayload(wo, site, recipients) {
    const techName = formatRecipientNamesList(recipients);
    const siteName = buildWoSiteDisplayName(wo, site);
    const monthName = getFullMonthName(wo?.visitMonth || wo?.scheduledDate) || 'Scheduled';
    const woLink = new URL(`workorder.html?id=${encodeURIComponent(wo?.id || '')}`, window.location.href).href;
    const to = (recipients || []).map(r => String(r?.email || '').trim()).filter(Boolean).join(',');

    const subject = 'New PM Work Order Reports Assigned';
    const body = [
        `${techName},`,
        '',
        `Preventative Maintenance work order # ${wo?.woNumber || ''} at ${siteName} for the ${monthName} inspection has been assigned to you on ${formatDate(wo?.scheduledDate)}.`,
        '',
        woLink,
        '',
        'Please review the materials, included equipment and associated tasking, and notify the office if you have any questions. All inspection items must be completed.'
    ].join('\n');

    return { to, cc: '', subject, body };
}

function buildWoReminderEmailPayload(wo, site, recipients) {
    const techName = formatRecipientNamesList(recipients);
    const siteName = buildWoSiteDisplayName(wo, site);
    const to = (recipients || []).map(r => String(r?.email || '').trim()).filter(Boolean).join(',');

    const subject = 'REMINDER - Complete Work Order Reports';
    const body = [
        `${techName},`,
        '',
        `Preventative Maintenance Work Order # ${wo?.woNumber || ''} at ${siteName} was marked as complete, but the reports have not been submitted as of ${formatDate(todayStr())}. Please complete the reports and submit them for review as soon as possible.`
    ].join('\n');

    return { to, cc: DISPATCH_EMAIL, subject, body };
}

async function sendWorkOrderTechEmail(wo, site, usersList, type = 'assignment') {
    if (!wo || !wo.id) return false;
    const assignedIds = Array.from(new Set(wo.assignedTechIds || []));
    if (assignedIds.length === 0) {
        showToast('No technicians are assigned to this Work Order.', 'warning');
        return false;
    }

    const assignedUsers = assignedIds
        .map(id => (usersList || []).find(u => u.id === id))
        .filter(Boolean);

    const withEmail = assignedUsers.filter(u => String(u.email || '').trim());
    const missingEmail = assignedUsers.filter(u => !String(u.email || '').trim());

    if (withEmail.length === 0) {
        showToast('No email address on file for assigned technician(s). Add emails under Admin → Team & Roles.', 'error', 4500);
        return false;
    }

    const payload = type === 'reminder'
        ? buildWoReminderEmailPayload(wo, site, withEmail)
        : buildWoAssignmentEmailPayload(wo, site, withEmail);

    openDispatchEmail(payload);

    const now = new Date().toISOString();
    const logEntry = {
        type,
        recipients: withEmail.map(u => ({
            id: u.id,
            name: u.name || 'Technician',
            email: String(u.email || '').trim()
        })),
        cc: payload.cc || '',
        sentBy: window.currentUserProfile?.name || 'Office Admin',
        sentAt: now
    };

    const existingLog = Array.isArray(wo.emailLog) ? [...wo.emailLog] : [];
    existingLog.push(logEntry);

    const updateData = {
        emailLog: existingLog,
        lastEmailedAt: now,
        updatedAt: now
    };
    if (type === 'assignment') {
        if (!wo.sentToTechAt) updateData.sentToTechAt = now;
        updateData.lastAssignedEmailAt = now;
    } else {
        updateData.lastReminderEmailAt = now;
    }

    try {
        await db.collection('workOrders').doc(wo.id).update(updateData);
        const skippedMsg = missingEmail.length > 0
            ? ` (Skipped ${missingEmail.map(u => u.name).join(', ')} — no email on file)`
            : '';
        showToast(
            `${type === 'reminder' ? 'Reminder' : 'Assignment'} email opened for ${formatRecipientNamesList(withEmail)}.${skippedMsg}`,
            missingEmail.length > 0 ? 'warning' : 'success',
            4500
        );
        return true;
    } catch (err) {
        console.error(err);
        showToast(err.message || 'Email opened, but failed to save email log.', 'error');
        return false;
    }
}

function openDispatchEmail({ to = DISPATCH_EMAIL, cc = '', subject = '', body = '' }) {
    const params = [];
    if (String(cc || '').trim()) {
        const ccList = String(cc)
            .split(',')
            .map(addr => encodeURIComponent(addr.trim()))
            .filter(Boolean)
            .join(',');
        if (ccList) params.push(`cc=${ccList}`);
    }
    if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
    if (body) params.push(`body=${encodeURIComponent(body)}`);
    const toList = String(to || DISPATCH_EMAIL)
        .split(',')
        .map(addr => encodeURIComponent(addr.trim()))
        .filter(Boolean)
        .join(',');
    const href = `mailto:${toList}${params.length ? '?' + params.join('&') : ''}`;
    window.location.href = href;
}

function dataUrlToFile(dataUrl, filename) {
    const parts = String(dataUrl || '').split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bin = atob(parts[1] || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], filename, { type: mime });
}

async function shareOrDownloadRequestPhotos(photos, prefix = 'parts_photo') {
    const list = (Array.isArray(photos) ? photos : [])
        .map(p => (typeof p === 'string' ? p : p?.dataUrl))
        .filter(Boolean);
    if (list.length === 0) return showToast('No photos attached to this request.', 'warning');

    const safePrefix = String(prefix || 'parts_photo').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40);
    const files = list.map((url, idx) => dataUrlToFile(url, `${safePrefix}_${idx + 1}.jpg`));

    if (navigator.share && navigator.canShare && navigator.canShare({ files })) {
        try {
            await navigator.share({
                files,
                title: `${prefix} Photos`,
                text: 'Attached photos for Parts Request'
            });
            return;
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }
    }

    // Fallback: 1-click download each photo cleanly
    files.forEach((file, idx) => {
        setTimeout(() => {
            const url = URL.createObjectURL(file);
            const a = document.createElement('a');
            a.href = url;
            a.download = file.name;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        }, idx * 180);
    });
    showToast(`Downloading ${files.length} photo${files.length === 1 ? '' : 's'} — attach to your email.`, 'info', 4000);
}

function getCompanyLogoSvg(cls = 'h-10') {
    const heightOnly = String(cls || 'h-10').replace(/\bw-\S+/g, '').trim() || 'h-10';
    return `<img src="NE_Air_Logo_red_white-1 (1).svg" alt="${esc(COMPANY_INFO.name)} Logo" class="${heightOnly} w-auto max-w-full object-contain">`;
}

/* =========================================================================
   GLOBAL TYPOGRAPHY, TOUCH OPTIMIZATION & STICKY RETURN-TO-TOP STYLES
   ========================================================================= */
function injectGlobalUiStyles() {
    if (document.getElementById('neas-global-ui-styles')) return;
    const style = document.createElement('style');
    style.id = 'neas-global-ui-styles';
    style.textContent = `
        /* ~10% larger base typography on desktop */
        html {
            font-size: 17.6px;
            scroll-behavior: smooth;
        }

        /* Optimized readability & touch targets on tablets and smartphones */
        @media (max-width: 1024px) {
            html {
                font-size: 18px;
            }
            #main-content button:not(.neas-search-clear-btn),
            #main-content a[class*="px-"],
            #main-content select,
            #main-content input[type="text"],
            #main-content input[type="date"],
            #main-content input[type="email"],
            #main-content input[type="number"],
            #main-content label[class*="cursor-pointer"],
            #modal-backdrop button:not(.neas-search-clear-btn),
            #modal-backdrop select,
            #modal-backdrop input[type="text"],
            #modal-backdrop input[type="date"],
            #modal-backdrop input[type="email"],
            #modal-backdrop input[type="number"] {
                min-height: 44px;
            }
            #main-content input[type="checkbox"],
            #modal-backdrop input[type="checkbox"] {
                width: 1.15rem;
                height: 1.15rem;
            }
        }

        @media print {
            html {
                font-size: 16px !important;
            }
            #scroll-top-btn {
                display: none !important;
            }
        }
    `;
    document.head.appendChild(style);
}

/* =========================================================================
   UTILITIES & STANDARDIZED DATA FORMATTERS
   ========================================================================= */
function esc(str) {
    return String(str === null || str === undefined ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function formatDate(val) {
    if (!val) return '—';
    const raw = String(val).trim();
    const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const d = dateOnly
        ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
        : new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function normalizeType(str) {
    return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function formatUpperCode(val) {
    return String(val || '').trim().toUpperCase();
}

function formatUnitTag(val) {
    return String(val || '').toUpperCase().replace(/[^A-Z0-9\-# ]/g, '').trim();
}

function formatBeltSize(val) {
    return String(val || '').toUpperCase().replace(/-/g, '').trim();
}

function formatTitleCase(val) {
    return String(val || '')
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/(^|[\s\-'])([a-zA-Z])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

/**
 * Formats Location / Area Served as Title Case while preserving ALL CAPS words/acronyms
 * (e.g., "main roof" -> "Main Roof", "MECH ROOM" -> "MECH ROOM", "2nd floor IT closet" -> "2nd Floor IT Closet").
 */
function formatLocationCase(val) {
    const cleaned = String(val || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) return '';
    return cleaned.split(' ').map(word => {
        if (/[A-Z]/.test(word) && word === word.toUpperCase()) {
            return word;
        }
        return word.replace(/(^|[\-\/'])([a-zA-Z])/g, (_, sep, ch) => sep + ch.toUpperCase())
            .replace(/([a-zA-Z])([A-Z]+)/g, (_, first, rest) => first + rest.toLowerCase());
    }).join(' ');
}

function formatPhone(val) {
    const digits = String(val || '').replace(/\D/g, '').slice(0, 10);
    if (!digits) return '';
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function formatFilterSize(val) {
    return String(val || '')
        .trim()
        .replace(/\s*[xX×]\s*/g, 'x')
        .replace(/[^0-9.x]/g, '');
}

function isValidFilterSize(val) {
    const cleaned = formatFilterSize(val);
    if (!cleaned) return true;
    return /^\d{1,2}(\.\d{1,3})?x\d{1,2}(\.\d{1,3})?x\d{1,2}(\.\d{1,3})?$/.test(cleaned);
}

function parseFilterSizeAndType(raw) {
    const str = String(raw || '').trim();
    if (!str) return { size: '', type: 'MERV 8', specialType: '', washable: false };
    let washable = false;
    let remainder = str;
    if (/\bwashable\b/i.test(remainder)) {
        washable = true;
        remainder = remainder.replace(/\bwashable\b/ig, '').trim();
    }
    let type = 'MERV 8';
    let specialType = '';
    for (const opt of MASTER_FILTER_TYPES) {
        const re = new RegExp(`\\b${opt.replace(/\s+/g, '\\s*')}\\b`, 'i');
        if (re.test(remainder)) {
            type = opt;
            remainder = remainder.replace(re, '').trim();
            break;
        }
    }
    const size = formatFilterSize(remainder);
    if (type === 'Special') {
        const leftover = remainder.replace(size, '').replace(/^[\s\-:(]+|[\s\-:)]+$/g, '').trim();
        if (leftover) specialType = leftover;
    }
    return { size, type, specialType, washable };
}

function formatFilterLabel(f) {
    if (!f) return '';
    const size = String(f.size || '').trim();
    const isWashable = Boolean(f.washable);
    const type = String(f.type || '').trim();
    const special = String(f.specialType || '').trim();

    const parts = [];
    if (size) parts.push(size);
    if (isWashable) parts.push('Washable');
    if (type === 'Special') {
        parts.push(special ? `Special (${special})` : 'Special');
    } else if (type && (!isWashable || size || type !== 'MERV 8')) {
        parts.push(type);
    }
    return parts.join(' ').trim();
}

function levenshteinDistance(a, b) {
    const s = String(a || '');
    const t = String(b || '');
    const m = s.length;
    const n = t.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = s[i - 1] === t[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
        }
    }
    return dp[m][n];
}

function getManufacturerSuggestions(inputVal, refList, maxResults = 6) {
    const q = formatUpperCode(inputVal);
    if (!q || !Array.isArray(refList) || refList.length === 0) return [];
    const scored = refList
        .map(m => formatUpperCode(m))
        .filter(Boolean)
        .map(candidate => {
            if (candidate === q) return { name: candidate, score: 100 };
            if (candidate.startsWith(q) || q.startsWith(candidate)) return { name: candidate, score: 90 - Math.abs(candidate.length - q.length) };
            if (candidate.includes(q) || q.includes(candidate)) return { name: candidate, score: 75 - Math.abs(candidate.length - q.length) };
            const dist = levenshteinDistance(q, candidate);
            const maxLen = Math.max(q.length, candidate.length);
            const ratio = 1 - (dist / maxLen);
            if (dist <= 2 || ratio >= 0.5) {
                return { name: candidate, score: Math.round(ratio * 70) };
            }
            return null;
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    const unique = [];
    const seen = new Set();
    for (const s of scored) {
        if (!seen.has(s.name)) {
            seen.add(s.name);
            unique.push(s.name);
        }
        if (unique.length >= maxResults) break;
    }
    return unique;
}

function getSeasonalInspectionLabel(dateOrMonth) {
    if (!dateOrMonth) return 'Preventative Maintenance Inspection';
    let monthIdx = -1;
    const raw = String(dateOrMonth).trim();

    if (typeof dateOrMonth === 'number' && dateOrMonth >= 1 && dateOrMonth <= 12) {
        monthIdx = dateOrMonth - 1;
    } else if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
        monthIdx = Number(raw.slice(5, 7)) - 1;
    } else {
        const abbr = raw.slice(0, 3).toLowerCase();
        monthIdx = MASTER_VISIT_MONTHS.findIndex(m => m.toLowerCase() === abbr);
        if (monthIdx === -1) {
            const parsed = new Date(raw);
            if (!Number.isNaN(parsed.getTime())) monthIdx = parsed.getMonth();
        }
    }

    if (monthIdx === 11 || monthIdx === 0 || monthIdx === 1) return 'Winter Inspection';
    if (monthIdx >= 2 && monthIdx <= 4) return 'Spring Inspection';
    if (monthIdx >= 5 && monthIdx <= 7) return 'Summer Inspection';
    if (monthIdx >= 8 && monthIdx <= 10) return 'Fall Inspection';
    return 'Preventative Maintenance Inspection';
}

function formatSiteAddress(site) {
    if (!site) return '';
    const streetParts = [site.address1 || site.Site_Address_1, site.address2 || site.Site_Address_2]
        .map(s => String(s || '').trim())
        .filter(Boolean);
    const city = String(site.city || site.City || '').trim();
    const state = String(site.state || site.State || '').trim();
    const zip = String(site.zip || site.Zip_Code || '').trim();
    const cityStateZip = [city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const combined = [...streetParts, cityStateZip].filter(Boolean).join(', ');
    return combined || String(site.Site_Address || site.address || '').trim();
}

function getSiteContacts(site) {
    if (!site) return [];
    const list = [];
    const pName = String(site.Primary_Contact_Name || site.primaryContactName || site.Contact_Name || '').trim();
    const pPhone = String(site.Primary_Contact_Phone || site.primaryContactPhone || site.Contact_Phone || '').trim();
    const pEmail = String(site.Primary_Contact_Email || site.primaryContactEmail || site.Contact_Email || '').trim();
    if (pName || pPhone || pEmail) {
        list.push({ name: pName, phone: pPhone, email: pEmail, isPrimary: true });
    }
    if (Array.isArray(site.additionalContacts)) {
        site.additionalContacts.forEach(c => {
            const name = String(c?.name || '').trim();
            const phone = String(c?.phone || '').trim();
            const email = String(c?.email || '').trim();
            if (name || phone || email) {
                list.push({ name, phone, email, isPrimary: false });
            }
        });
    }
    return list;
}

function matchesSearchQuery(fields, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const haystack = (fields || []).map(f => String(f || '').toLowerCase()).join(' ');
    return q.split(/\s+/).every(tok => haystack.includes(tok));
}

function getStatusBadgeClass(status) {
    switch (status) {
        case 'Open': return 'bg-slate-200 text-slate-800';
        case 'In Progress': return 'bg-blue-100 text-blue-800';
        case 'Pending Office Review': return 'bg-amber-100 text-amber-800';
        case 'Approved & Closed': return 'bg-emerald-100 text-emerald-800';
        default: return 'bg-slate-100 text-slate-700';
    }
}

function isAdmin() {
    return window.currentUserProfile?.role === 'Office Admin';
}

function isHomePage() {
    const p = (window.location.pathname || '').toLowerCase();
    return p.endsWith('/home.html') || p === 'home.html';
}

/* =========================================================================
   GLOBAL SEARCH INPUT CLEAR BUTTON (ALL PAGES & MODALS)
   ========================================================================= */
function setupGlobalSearchClearButtons() {
    if (window._neasSearchClearInitialized) return;
    window._neasSearchClearInitialized = true;

    const isSearchInput = (el) => {
        if (!el || el.tagName !== 'INPUT') return false;
        if (el.dataset.noClear === 'true') return false;
        const t = (el.type || 'text').toLowerCase();
        if (t !== 'text' && t !== 'search') return false;
        const id = (el.id || '').toLowerCase();
        const ph = (el.placeholder || '').toLowerCase();
        return t === 'search' || id.includes('search') || ph.includes('search');
    };

    const enhanceInput = (input) => {
        if (!isSearchInput(input)) return;
        if (input.parentElement?.classList.contains('neas-search-wrap')) {
            const btn = input.parentElement.querySelector('.neas-search-clear-btn');
            if (btn) btn.classList.toggle('hidden', !input.value);
            return;
        }
        if (!input.parentNode) return;

        const wrap = document.createElement('span');
        wrap.className = 'neas-search-wrap relative inline-flex items-center';

        // Transfer layout/width classes from the input to the wrapper so layout stays identical
        const layoutRe = /^(w-|sm:w-|md:w-|lg:w-|xl:w-|flex-|min-w-|max-w-|col-span-|sm:col-span-)/;
        const classes = Array.from(input.classList);
        let hasWidthClass = false;
        classes.forEach(cls => {
            if (layoutRe.test(cls)) {
                wrap.classList.add(cls);
                input.classList.remove(cls);
                hasWidthClass = true;
            }
        });
        if (!hasWidthClass) wrap.classList.add('w-full');

        input.classList.add('w-full', 'pr-8');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.title = 'Clear search';
        btn.setAttribute('aria-label', 'Clear search');
        btn.className = 'neas-search-clear-btn absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 hover:text-slate-900 flex items-center justify-center text-[10px] transition' + (input.value ? '' : ' hidden');
        btn.innerHTML = '<i class="fa-solid fa-xmark"></i>';

        btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
        });
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            input.value = '';
            btn.classList.add('hidden');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.focus();
        });

        const wasFocused = (document.activeElement === input);
        const selStart = wasFocused ? input.selectionStart : null;
        const selEnd = wasFocused ? input.selectionEnd : null;

        input.parentNode.insertBefore(wrap, input);
        wrap.appendChild(input);
        wrap.appendChild(btn);

        if (wasFocused) {
            input.focus();
            if (selStart !== null && selEnd !== null) {
                try { input.setSelectionRange(selStart, selEnd); } catch (_) {}
            }
        }
    };

    const scanAll = (root = document) => {
        if (!root || !root.querySelectorAll) return;
        root.querySelectorAll('input').forEach(enhanceInput);
    };

    document.addEventListener('input', (e) => {
        const target = e.target;
        if (target?.tagName === 'INPUT' && target.parentElement?.classList.contains('neas-search-wrap')) {
            const btn = target.parentElement.querySelector('.neas-search-clear-btn');
            if (btn) btn.classList.toggle('hidden', !target.value);
        }
    }, true);

    const observer = new MutationObserver(() => {
        scanAll(document.body);
    });

    if (document.body) {
        scanAll(document.body);
        observer.observe(document.body, { childList: true, subtree: true });
    } else {
        window.addEventListener('DOMContentLoaded', () => {
            scanAll(document.body);
            observer.observe(document.body, { childList: true, subtree: true });
        });
    }
}

/* =========================================================================
   TOASTS & MODALS
   ========================================================================= */
function showToast(message, type = 'info', duration = 3800) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none';
        document.body.appendChild(container);
    }

    const styles = {
        success: 'bg-emerald-600 text-white',
        error: 'bg-rose-600 text-white',
        warning: 'bg-amber-500 text-slate-950',
        info: 'bg-slate-900 text-white'
    };
    const icons = {
        success: 'fa-circle-check',
        error: 'fa-circle-exclamation',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info'
    };

    const el = document.createElement('div');
    el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2.5 transition-all duration-300 ${styles[type] || styles.info}`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span class="flex-1">${esc(message)}</span>`;
    container.appendChild(el);

    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(-6px)';
        setTimeout(() => el.remove(), 280);
    }, duration);
}

function openModal(title, bodyHtml, footerHtml = '', maxWidthCls = 'max-w-2xl') {
    const backdrop = document.getElementById('modal-backdrop');
    const dialog = document.getElementById('modal-dialog');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    const footerEl = document.getElementById('modal-footer');
    if (!backdrop || !dialog) return;

    dialog.className = `bg-white rounded-2xl shadow-2xl border border-slate-200 w-full ${maxWidthCls} max-h-[90vh] flex flex-col overflow-hidden`;
    if (titleEl) titleEl.textContent = title || '';
    if (bodyEl) bodyEl.innerHTML = bodyHtml || '';
    if (footerEl) {
        footerEl.innerHTML = footerHtml || '';
        footerEl.classList.toggle('hidden', !footerHtml);
    }
    backdrop.classList.remove('hidden');
}

function closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop) backdrop.classList.add('hidden');
}

/* =========================================================================
   STICKY RETURN TO TOP BUTTON
   ========================================================================= */
function setupReturnToTopButton() {
    if (document.getElementById('scroll-top-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'scroll-top-btn';
    btn.type = 'button';
    btn.title = 'Return to Top';
    btn.setAttribute('aria-label', 'Return to Top');
    btn.className = 'hidden fixed bottom-5 right-5 z-40 px-3.5 py-2.5 rounded-full bg-slate-900/90 hover:bg-red-600 text-white text-xs font-extrabold shadow-lg border border-white/15 backdrop-blur flex items-center gap-1.5 transition-all';
    btn.innerHTML = '<i class="fa-solid fa-arrow-up"></i><span>Top</span>';
    btn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.appendChild(btn);

    const toggleBtn = () => {
        btn.classList.toggle('hidden', window.scrollY < 260);
    };
    window.addEventListener('scroll', toggleBtn, { passive: true });
    toggleBtn();
}

/* =========================================================================
   SIDEBAR NAVIGATION & LIVE BADGE COUNTS
   ========================================================================= */
function buildSidebarLinksHtml(activePage, admin) {
    const linkCls = (id) => activePage === id
        ? 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition bg-red-600 text-white shadow-sm'
        : 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition text-slate-300 hover:bg-slate-800 hover:text-white';

    const badgeSpan = (badgeId, colorCls) =>
        `<span id="${badgeId}" class="hidden ml-auto px-2 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${colorCls}"></span>`;

    const primaryLinks = [
        `<a href="home.html" class="${linkCls('home')}">
            <i class="fa-solid fa-house w-4 text-center"></i>
            <span>Home</span>
        </a>`,
        `<a href="index.html" class="${linkCls('workorders')}">
            <i class="fa-solid fa-clipboard-list w-4 text-center"></i>
            <span>Work Orders</span>
            ${badgeSpan('nav-badge-wo', 'bg-blue-500 text-white')}
        </a>`
    ];

    if (admin) {
        primaryLinks.push(
            `<a href="sites.html" class="${linkCls('sites')}">
                <i class="fa-solid fa-building w-4 text-center"></i>
                <span>Sites &amp; Contracts</span>
            </a>`,
            `<a href="queues.html#review" class="${linkCls('review')}">
                <i class="fa-solid fa-file-pdf w-4 text-center"></i>
                <span>Office Review</span>
                ${badgeSpan('nav-badge-review', 'bg-amber-400 text-slate-950')}
            </a>`,
            `<a href="queues.html#changes" class="${linkCls('changes')}">
                <i class="fa-solid fa-code-pull-request w-4 text-center"></i>
                <span>Change Queue</span>
                ${badgeSpan('nav-badge-changes', 'bg-sky-400 text-slate-950')}
            </a>`,
            `<a href="queues.html#parts" class="${linkCls('parts')}">
                <i class="fa-solid fa-gears w-4 text-center"></i>
                <span>Parts Queue</span>
                ${badgeSpan('nav-badge-parts', 'bg-indigo-400 text-slate-950')}
            </a>`,
            `<a href="queues.html#worequests" class="${linkCls('worequests')}">
                <i class="fa-solid fa-file-circle-plus w-4 text-center"></i>
                <span>WO Requests</span>
                ${badgeSpan('nav-badge-worequests', 'bg-amber-400 text-slate-950')}
            </a>`
        );
    }

    primaryLinks.push(
        `<a href="queues.html#deficiencies" class="${linkCls('deficiencies')}">
            <i class="fa-solid fa-triangle-exclamation w-4 text-center"></i>
            <span>Fail Queue</span>
            ${badgeSpan('nav-badge-fail', 'bg-rose-500 text-white')}
        </a>`
    );

    const adminSection = admin ? `
        <div class="pt-4 mt-4 border-t border-slate-800">
            <div class="px-3 mb-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Admin</div>
            <div class="space-y-1">
                <a href="admin.html#users" class="${linkCls('users')}">
                    <i class="fa-solid fa-users-gear w-4 text-center"></i>
                    <span>Team &amp; Roles</span>
                </a>
                <a href="admin.html#tasks" class="${linkCls('tasks')}">
                    <i class="fa-solid fa-list-check w-4 text-center"></i>
                    <span>Task Matrix</span>
                </a>
                <a href="admin.html#import" class="${linkCls('import')}">
                    <i class="fa-solid fa-file-csv w-4 text-center"></i>
                    <span>CSV Import</span>
                </a>
            </div>
        </div>
    ` : '';

    return `<div class="space-y-1">${primaryLinks.join('')}</div>${adminSection}`;
}

function setSidebarBadge(id, count) {
    const ids = [id, id.replace(/^nav-badge-/, 'home-badge-')];
    ids.forEach(targetId => {
        const el = document.getElementById(targetId);
        if (!el) return;
        if (count > 0) {
            el.textContent = String(count);
            el.classList.remove('hidden');
        } else {
            el.textContent = '';
            el.classList.add('hidden');
        }
    });
}

function subscribeSidebarBadges() {
    const admin = isAdmin();
    const myId = window.currentUserProfile?.id || '';
    const myName = window.currentUserProfile?.name || '';

    let latestWos = [];
    let latestDefs = [];

    const recomputeWoAndFailBadges = () => {
        const visibleWos = admin
            ? latestWos
            : latestWos.filter(wo => Array.isArray(wo.assignedTechIds) && wo.assignedTechIds.includes(myId));

        const woActiveCount = visibleWos.filter(w => w.status === 'Open' || w.status === 'In Progress').length;
        setSidebarBadge('nav-badge-wo', woActiveCount);

        if (admin) {
            const reviewCount = latestWos.filter(w => w.status === 'Pending Office Review').length;
            setSidebarBadge('nav-badge-review', reviewCount);
        }

        const myWoIds = new Set(visibleWos.map(w => w.id));
        const visibleDefs = admin
            ? latestDefs
            : latestDefs.filter(d => myWoIds.has(d.woId) || (myName && d.reportedBy === myName));

        const failActiveCount = visibleDefs.filter(d => {
            const st = d.status || 'Open';
            return st === 'Open' || st === 'Open / In Progress' || st === 'Quoted / In Progress';
        }).length;
        setSidebarBadge('nav-badge-fail', failActiveCount);
    };

    db.collection('workOrders').onSnapshot((snap) => {
        latestWos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        recomputeWoAndFailBadges();
    }, (err) => console.error(err));

    db.collection('deficiencies').onSnapshot((snap) => {
        latestDefs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        recomputeWoAndFailBadges();
    }, (err) => console.error(err));

    if (admin) {
        db.collection('changeQueue').onSnapshot((snap) => {
            const pendingCount = snap.docs
                .map(d => d.data())
                .filter(c => (c.status || 'Pending') === 'Pending').length;
            setSidebarBadge('nav-badge-changes', pendingCount);
        }, (err) => console.error(err));

        db.collection('partsRequests').onSnapshot((snap) => {
            const count = snap.docs.filter(d => {
                const st = String(d.data()?.status || 'Pending').trim().toLowerCase();
                return st !== 'closed';
            }).length;
            setSidebarBadge('nav-badge-parts', count);
        }, (err) => console.error(err));

        db.collection('woRequests').onSnapshot((snap) => {
            const count = snap.docs.filter(d => {
                const st = String(d.data()?.status || 'Pending').trim().toLowerCase();
                return st !== 'closed';
            }).length;
            setSidebarBadge('nav-badge-worequests', count);
        }, (err) => console.error(err));
    }
}

window._pendingUserPartsRequests = [];
window._pendingUserWoRequests = [];

function shouldShowPendingEmailBarOnCurrentPage() {
    const p = (window.location.pathname || '').toLowerCase();
    return (
        p === '/' ||
        p.endsWith('/home.html') || p === 'home.html' ||
        p.endsWith('/index.html') || p === 'index.html' ||
        p.endsWith('/workorder.html') || p === 'workorder.html' ||
        p.endsWith('/inspect.html') || p === 'inspect.html'
    );
}

function renderPendingEmailBar() {
    const bar = document.getElementById('pending-email-bar');
    if (!bar) return;
    if (!shouldShowPendingEmailBarOnCurrentPage()) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
    }

    const pCount = (window._pendingUserPartsRequests || []).length;
    const wCount = (window._pendingUserWoRequests || []).length;
    if (pCount === 0 && wCount === 0) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
    }

    bar.classList.remove('hidden');
    bar.innerHTML = `
        <div class="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex items-center gap-2.5 text-amber-950 font-bold">
                <i class="fa-solid fa-envelope-open-text text-amber-600 text-sm"></i>
                <span>You have unsent dispatch email${(pCount + wCount) === 1 ? '' : 's'} ready to send:</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                ${pCount > 0 ? `
                    <button type="button" onclick="openPendingEmailsModal('parts')" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold shadow-xs transition flex items-center gap-1.5">
                        <i class="fa-solid fa-gears"></i>
                        <span>Send Parts Request (${pCount})</span>
                    </button>
                ` : ''}
                ${wCount > 0 ? `
                    <button type="button" onclick="openPendingEmailsModal('wo')" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold shadow-xs transition flex items-center gap-1.5">
                        <i class="fa-solid fa-file-circle-plus"></i>
                        <span>Send WO Request (${wCount})</span>
                    </button>
                ` : ''}
            </div>
        </div>
    `;
}

function subscribePendingUserEmails() {
    if (!shouldShowPendingEmailBarOnCurrentPage()) return;
    const myId = window.currentUserProfile?.id || '';
    const myName = window.currentUserProfile?.name || '';
    if (!myId && !myName) return;

    const isMinePending = (docData) => {
        if (!docData) return false;
        if (String(docData.emailStatus || '').trim() !== 'Pending') return false;
        if (myId && docData.techId) return docData.techId === myId;
        if (myName && docData.techName) return String(docData.techName).trim().toLowerCase() === myName.trim().toLowerCase();
        return false;
    };

    db.collection('partsRequests').onSnapshot((snap) => {
        window._pendingUserPartsRequests = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(isMinePending)
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        renderPendingEmailBar();
        if (document.getElementById('pending-emails-modal-root')) {
            const kind = document.getElementById('pending-emails-modal-root').dataset.kind;
            renderPendingEmailsModalBody(kind);
        }
    }, (err) => console.error(err));

    db.collection('woRequests').onSnapshot((snap) => {
        window._pendingUserWoRequests = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(isMinePending)
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        renderPendingEmailBar();
        if (document.getElementById('pending-emails-modal-root')) {
            const kind = document.getElementById('pending-emails-modal-root').dataset.kind;
            renderPendingEmailsModalBody(kind);
        }
    }, (err) => console.error(err));
}

function openPendingEmailsModal(kind) {
    const title = kind === 'parts' ? 'Send Pending Parts Request Email(s)' : 'Send Pending Work Order Request Email(s)';
    const footer = `<button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Close</button>`;
    openModal(title, `<div id="pending-emails-modal-root" data-kind="${esc(kind)}"></div>`, footer, 'max-w-2xl');
    renderPendingEmailsModalBody(kind);
}

function renderPendingEmailsModalBody(kind) {
    const root = document.getElementById('pending-emails-modal-root');
    if (!root) return;
    const list = kind === 'parts' ? (window._pendingUserPartsRequests || []) : (window._pendingUserWoRequests || []);

    if (list.length === 0) {
        root.innerHTML = `
            <div class="p-8 text-center text-xs text-slate-500 space-y-2">
                <i class="fa-solid fa-circle-check text-3xl text-emerald-500"></i>
                <p class="font-extrabold text-slate-800 text-sm">All emails sent!</p>
                <p>You have no pending ${kind === 'parts' ? 'Parts Request' : 'Work Order Request'} emails remaining.</p>
            </div>
        `;
        return;
    }

    root.innerHTML = `
        <div class="space-y-3 text-xs">
            <p class="text-slate-600">
                Click <strong>Email Dispatch</strong> to open your email app pre-filled to <strong class="font-mono">${esc(DISPATCH_EMAIL)}</strong>${window.currentUserProfile?.email ? ` (CC: <span class="font-mono">${esc(window.currentUserProfile.email)}</span>)` : ''}.
            </p>
            ${list.map(item => {
                const photosCount = Array.isArray(item.photos) ? item.photos.length : 0;
                return `
                    <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div class="font-extrabold text-slate-900 text-sm">${esc(item.siteName || item.siteKey)} — <span class="font-mono">${esc(item.equipmentTag)}</span></div>
                                <div class="text-[11px] text-slate-500">WO #${esc(item.woNumber || '—')} • ${esc(formatDate(item.dateSubmitted || item.createdAt))}</div>
                            </div>
                            ${kind === 'parts' && photosCount > 0 ? `<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold"><i class="fa-solid fa-camera mr-1"></i>${photosCount} Photo${photosCount === 1 ? '' : 's'}</span>` : ''}
                        </div>
                        <div class="flex flex-wrap items-center gap-2 pt-1">
                            <button type="button" onclick="triggerPendingDispatchEmail('${esc(kind)}', '${esc(item.id)}')" class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold shadow-xs">
                                <i class="fa-solid fa-envelope mr-1.5"></i>Email Dispatch
                            </button>
                            ${kind === 'parts' && photosCount > 0 ? `
                                <button type="button" onclick="downloadPendingPartsPhotos('${esc(item.id)}')" class="px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold">
                                    <i class="fa-solid fa-share-from-square mr-1.5"></i>Download / Share Photos (${photosCount})
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

async function triggerPendingDispatchEmail(kind, docId) {
    const col = kind === 'parts' ? 'partsRequests' : 'woRequests';
    const list = kind === 'parts' ? (window._pendingUserPartsRequests || []) : (window._pendingUserWoRequests || []);
    const item = list.find(x => x.id === docId);
    if (!item) return;

    const myEmail = window.currentUserProfile?.email || '';
    const payload = kind === 'parts'
        ? buildPartsRequestEmailPayload(item, myEmail)
        : buildWoRequestEmailPayload(item, myEmail);

    openDispatchEmail(payload);

    try {
        await db.collection(col).doc(docId).update({
            emailStatus: 'Sent',
            emailedTo: DISPATCH_EMAIL,
            emailedCc: payload.cc || '',
            emailedBy: window.currentUserProfile?.name || 'Technician',
            emailedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });
        showToast(`Opened email to ${DISPATCH_EMAIL}.`, 'success');
    } catch (err) {
        console.error(err);
    }
}

function downloadPendingPartsPhotos(docId) {
    const item = (window._pendingUserPartsRequests || []).find(x => x.id === docId);
    if (!item) return;
    shareOrDownloadRequestPhotos(item.photos, `${item.equipmentTag || 'parts'}_request`);
}

function toggleMobileSidebar(forceOpen = null) {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('mobile-sidebar-overlay');
    if (!sidebar || !overlay) return;
    const isClosed = sidebar.classList.contains('-translate-x-full');
    const open = forceOpen !== null ? forceOpen : isClosed;
    sidebar.classList.toggle('-translate-x-full', !open);
    overlay.classList.toggle('hidden', !open);
}

/* =========================================================================
   AUTHENTICATION (SESSION-ONLY PIN SIGN-IN) & PAGE SHELL BOOTSTRAP
   ========================================================================= */
function signOutUser() {
    sessionStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    window.currentUserProfile = null;
    if (isHomePage()) {
        window.location.reload();
    } else {
        window.location.href = 'home.html';
    }
}

function renderPinLoginScreen(onSuccess) {
    document.body.innerHTML = `
        <div class="min-h-screen bg-slate-900 flex items-center justify-center p-4">
            <div class="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6">
                <div class="flex flex-col items-center text-center space-y-4">
                    <div class="w-full bg-slate-900 rounded-2xl px-5 py-4 flex items-center justify-center">
                        ${getCompanyLogoSvg('h-16')}
                    </div>
                    <h1 class="text-xl font-extrabold text-slate-900 tracking-tight">NEAS PM Service Portal</h1>
                </div>

                <div id="portal-landing-actions">
                    <button type="button" id="show-pin-login-btn" class="w-full py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-sm font-extrabold shadow-sm transition">
                        Log In
                    </button>
                </div>

                <form id="pin-login-form" class="hidden space-y-4">
                    <div>
                        <label class="block text-xs font-bold text-slate-700 mb-1.5">Team PIN (4–6 digits)</label>
                        <input id="pin-input" type="password" inputmode="numeric" maxlength="6" autocomplete="off"
                            placeholder="••••"
                            class="w-full text-center tracking-[0.5em] text-xl font-mono font-extrabold rounded-2xl border border-slate-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-red-500">
                    </div>
                    <div id="pin-error" class="hidden text-xs font-bold text-rose-600 text-center"></div>
                    <button type="submit" id="pin-submit-btn" class="w-full py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-sm font-extrabold shadow-sm transition">
                        Sign In
                    </button>
                    <button type="button" id="cancel-pin-login-btn" class="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition">
                        Back
                    </button>
                </form>

                <div id="first-admin-setup" class="hidden pt-4 border-t border-slate-200 space-y-3 text-xs">
                    <p class="font-bold text-slate-800 text-center">No team members found yet. Create the first Office Admin:</p>
                    <input id="setup-admin-name" type="text" placeholder="Full Name" class="w-full rounded-xl border border-slate-300 px-3 py-2">
                    <input id="setup-admin-pin" type="text" inputmode="numeric" maxlength="6" placeholder="4–6 Digit PIN" class="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold">
                    <button type="button" id="setup-admin-btn" class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">
                        Create First Office Admin
                    </button>
                </div>
            </div>
        </div>
        <div id="toast-container" class="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none"></div>
    `;

    const landingActions = document.getElementById('portal-landing-actions');
    const pinForm = document.getElementById('pin-login-form');
    const pinInput = document.getElementById('pin-input');
    const pinError = document.getElementById('pin-error');

    document.getElementById('show-pin-login-btn')?.addEventListener('click', () => {
        landingActions?.classList.add('hidden');
        pinForm?.classList.remove('hidden');
        pinInput?.focus();
    });

    document.getElementById('cancel-pin-login-btn')?.addEventListener('click', () => {
        pinForm?.classList.add('hidden');
        landingActions?.classList.remove('hidden');
        if (pinInput) pinInput.value = '';
        pinError?.classList.add('hidden');
    });

    db.collection('users').limit(1).get().then((snap) => {
        if (snap.empty) {
            const box = document.getElementById('first-admin-setup');
            if (box) box.classList.remove('hidden');
        }
    }).catch(() => {});

    document.getElementById('pin-login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const pin = (document.getElementById('pin-input').value || '').trim();
        const errEl = document.getElementById('pin-error');
        const btn = document.getElementById('pin-submit-btn');
        errEl.classList.add('hidden');

        if (!/^\d{4,6}$/.test(pin)) {
            errEl.textContent = 'Enter a valid 4–6 digit PIN.';
            errEl.classList.remove('hidden');
            return;
        }

        btn.disabled = true;
        btn.textContent = 'Signing in...';
        try {
            const snap = await db.collection('users').where('pin', '==', pin).get();
            const match = snap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .find(u => (u.status || 'Active') !== 'Inactive');

            if (!match) {
                errEl.textContent = 'Invalid or inactive PIN. Please try again.';
                errEl.classList.remove('hidden');
                btn.disabled = false;
                btn.textContent = 'Sign In';
                return;
            }

            localStorage.removeItem(STORAGE_USER_KEY);
            sessionStorage.setItem(STORAGE_USER_KEY, match.id);
            window.currentUserProfile = match;
            onSuccess();
        } catch (err) {
            errEl.textContent = err.message || 'Sign-in failed.';
            errEl.classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = 'Sign In';
        }
    });

    const setupBtn = document.getElementById('setup-admin-btn');
    if (setupBtn) {
        setupBtn.addEventListener('click', async () => {
            const name = formatTitleCase(document.getElementById('setup-admin-name').value || '');
            const pin = (document.getElementById('setup-admin-pin').value || '').trim();
            if (!name || !/^\d{4,6}$/.test(pin)) {
                return showToast('Enter a name and a 4–6 digit PIN.', 'error');
            }
            const id = uid('usr');
            const profile = {
                id,
                name,
                role: 'Office Admin',
                pin,
                status: 'Active',
                createdAt: new Date().toISOString()
            };
            await db.collection('users').doc(id).set(profile);
            localStorage.removeItem(STORAGE_USER_KEY);
            sessionStorage.setItem(STORAGE_USER_KEY, id);
            window.currentUserProfile = profile;
            onSuccess();
        });
    }
}

function renderAppShell({ activePage, title, subtitle, adminOnly, onReady }) {
    const user = window.currentUserProfile;
    const admin = isAdmin();

    document.body.innerHTML = `
        <div id="app-shell" class="min-h-screen flex bg-slate-100 text-slate-900">
            <div id="mobile-sidebar-overlay" onclick="toggleMobileSidebar(false)" class="hidden fixed inset-0 bg-slate-950/50 z-40 lg:hidden"></div>

            <aside id="app-sidebar" class="fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-slate-900 text-white flex flex-col transform -translate-x-full lg:translate-x-0 transition-transform duration-200">
                <div class="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
                    <a href="home.html" class="block flex-1 min-w-0">
                        ${getCompanyLogoSvg('max-h-20 object-left')}
                    </a>
                    <button onclick="toggleMobileSidebar(false)" class="lg:hidden p-1.5 text-slate-400 hover:text-white shrink-0">
                        <i class="fa-solid fa-xmark text-base"></i>
                    </button>
                </div>

                <nav class="flex-1 overflow-y-auto p-3">
                    ${buildSidebarLinksHtml(activePage, admin)}
                </nav>

                <div class="p-3 border-t border-slate-800 bg-slate-950/40 space-y-2">
                    <div class="px-2">
                        <div class="text-xs font-extrabold text-white truncate">${esc(user?.name || 'User')}</div>
                        <div class="text-[10px] font-bold text-slate-400">${esc(user?.role || '')}</div>
                    </div>
                    <button onclick="signOutUser()" class="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition">
                        <i class="fa-solid fa-right-from-bracket"></i>
                        <span>Sign Out</span>
                    </button>
                </div>
            </aside>

            <div class="flex-1 min-w-0 flex flex-col">
                <header class="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        <button onclick="toggleMobileSidebar(true)" class="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50">
                            <i class="fa-solid fa-bars"></i>
                        </button>
                        <div class="min-w-0">
                            <h1 class="text-base sm:text-lg font-extrabold text-slate-900 truncate">${esc(title || '')}</h1>
                            ${subtitle ? `<p class="text-[11px] text-slate-500 truncate">${esc(subtitle)}</p>` : ''}
                        </div>
                    </div>
                    <div class="hidden sm:flex items-center gap-2 text-xs font-bold text-slate-600 shrink-0">
                        <span class="px-2.5 py-1 rounded-full ${admin ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'} text-[11px]">${esc(user?.role || '')}</span>
                    </div>
                </header>

                <div id="pending-email-bar" class="hidden px-4 sm:px-6 pt-4 max-w-7xl w-full mx-auto"></div>
                <main id="main-content" class="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5"></main>
            </div>
        </div>

        <div id="modal-backdrop" class="hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
            <div id="modal-dialog" class="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                    <h3 id="modal-title" class="text-sm font-extrabold text-slate-900 truncate"></h3>
                    <button onclick="closeModal()" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div id="modal-body" class="p-5 overflow-y-auto flex-1"></div>
                <div id="modal-footer" class="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2"></div>
            </div>
        </div>

        <div id="toast-container" class="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none"></div>
        <div id="print-container" class="hidden p-6"></div>
    `;

    setupReturnToTopButton();
    setupGlobalSearchClearButtons();
    subscribeSidebarBadges();
    subscribePendingUserEmails();

    if (adminOnly && !admin) {
        const main = document.getElementById('main-content');
        if (main) {
            main.innerHTML = `
                <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs space-y-3">
                    <i class="fa-solid fa-lock text-3xl text-slate-400"></i>
                    <p class="text-sm font-extrabold text-slate-900">Office Admin Access Required</p>
                    <p class="text-slate-500">This page is restricted to Office Administrators.</p>
                    <a href="home.html" class="inline-block px-4 py-2 rounded-xl bg-slate-900 text-white font-bold">Return to Home</a>
                </div>
            `;
        }
        return;
    }

    if (typeof onReady === 'function') {
        onReady();
    }
}

async function initPage(config) {
    injectGlobalUiStyles();

    const start = () => renderAppShell(config);
    const afterLogin = () => {
        if (!isHomePage()) {
            window.location.href = 'home.html';
        } else {
            start();
        }
    };

    // Clear any legacy localStorage login so every fresh browser session prompts for PIN
    localStorage.removeItem(STORAGE_USER_KEY);
    const savedId = sessionStorage.getItem(STORAGE_USER_KEY);

    if (savedId) {
        try {
            const doc = await db.collection('users').doc(savedId).get();
            if (doc.exists) {
                const profile = { id: doc.id, ...doc.data() };
                if ((profile.status || 'Active') !== 'Inactive') {
                    window.currentUserProfile = profile;
                    start();
                    return;
                }
            }
        } catch (err) {
            console.error('Session restore failed:', err);
        }
        sessionStorage.removeItem(STORAGE_USER_KEY);
    }

    renderPinLoginScreen(afterLogin);
}

/* =====================================================================
   GLOBAL SCROLL-TO-TOP (ALL PAGES & MODALS)
   ===================================================================== */
(function () {
    if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
    }

    function scrollPageToTop() {
        window.scrollTo(0, 0);
        if (document.documentElement) document.documentElement.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
        document.querySelectorAll('main, #main-content, #app-shell').forEach(el => {
            if (el && el.scrollTop) el.scrollTop = 0;
        });
    }

    function scrollModalToTop() {
        const backdrop = document.getElementById('modal-backdrop');
        const body = document.getElementById('modal-body');
        if (backdrop) {
            backdrop.scrollTop = 0;
            backdrop.querySelectorAll('*').forEach(el => {
                if (el.scrollTop) el.scrollTop = 0;
            });
        }
        if (body) body.scrollTop = 0;
    }

    window.scrollPageToTop = scrollPageToTop;
    window.scrollModalToTop = scrollModalToTop;

    scrollPageToTop();
    window.addEventListener('DOMContentLoaded', scrollPageToTop);
    window.addEventListener('load', () => requestAnimationFrame(scrollPageToTop));
    window.addEventListener('pageshow', () => requestAnimationFrame(scrollPageToTop));
    window.addEventListener('hashchange', () => requestAnimationFrame(scrollPageToTop));

    if (typeof window.openModal === 'function') {
        const _origOpenModal = window.openModal;
        window.openModal = function (...args) {
            const res = _origOpenModal.apply(this, args);
            scrollModalToTop();
            requestAnimationFrame(scrollModalToTop);
            return res;
        };
    }

    if (typeof window.initPage === 'function') {
        const _origInitPage = window.initPage;
        window.initPage = function (opts = {}) {
            const origOnReady = opts.onReady;
            return _origInitPage.call(this, {
                ...opts,
                onReady: (...readyArgs) => {
                    scrollPageToTop();
                    const out = typeof origOnReady === 'function' ? origOnReady(...readyArgs) : undefined;
                    requestAnimationFrame(scrollPageToTop);
                    return out;
                }
            });
        };
    }
})();
