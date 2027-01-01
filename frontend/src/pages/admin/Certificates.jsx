import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { Plus, Trash2, Save, FolderOpen, Eye, Download, ImageIcon, FileSpreadsheet } from 'lucide-react';
import { PageHeader, FormField, inputCls, selectCls } from '../../components/ui/index';

const FONTS = ['Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Verdana'];

let nextLabelId = 1;
const makeLabel = (overrides = {}) => ({
  id: nextLabelId++,
  column: '',
  fontSize: 48,
  fontColor: '#000000',
  fontFamily: 'Arial',
  xPosition: 50,
  yPosition: 30,
  ...overrides,
});

const cellText = (value) => (value === undefined || value === null ? '' : String(value));
const sanitizeFilename = (name) => cellText(name).replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'certificate';

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image')); };
    img.src = url;
  });
}

async function parseSheet(file) {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
  if (rows.length < 2) throw new Error('File must have a header row and at least one data row');

  const headerRow = rows[0].map(cellText);
  const headers = headerRow.filter(Boolean);
  const data = rows.slice(1)
    .filter(row => row.some(cell => cellText(cell).trim() !== ''))
    .map(row => Object.fromEntries(headerRow.map((h, i) => [h, cellText(row[i])]).filter(([h]) => h)));
  return { headers, data };
}

// Draws the template + labels on `canvas`; returns hit boxes for each label (in canvas pixels).
function drawCertificate(canvas, template, row, labels) {
  canvas.width = template.naturalWidth;
  canvas.height = template.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(template, 0, 0);

  const bounds = [];
  labels.forEach(label => {
    const text = cellText(row[label.column]);
    if (!label.column || !text) return;
    ctx.font = `${label.fontSize}px "${label.fontFamily}"`;
    ctx.fillStyle = label.fontColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const x = (label.xPosition / 100) * canvas.width;
    const y = (label.yPosition / 100) * canvas.height;
    const width = ctx.measureText(text).width;
    bounds.push({ id: label.id, x: x - width / 2, y: y - label.fontSize / 2, width, height: label.fontSize });
    ctx.fillText(text, x, y);
  });
  return bounds;
}

const canvasToBlob = (canvas) => new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Certificates() {
  const [template, setTemplate] = useState(null); // { img, url }
  const [sheet, setSheet] = useState(null); // { headers, data, fileName }
  const [sheetError, setSheetError] = useState('');
  const [labels, setLabels] = useState([]);
  const [previewOn, setPreviewOn] = useState(false);
  const [downloadMode, setDownloadMode] = useState('zip');
  const [progress, setProgress] = useState(null); // { done, total }

  const canvasRef = useRef(null);
  const boundsRef = useRef([]);
  const dragRef = useRef(null); // label id being dragged
  const settingsInputRef = useRef(null);

  const activeLabels = labels.filter(l => l.column);
  const ready = !!template && !!sheet && activeLabels.length > 0;

  useEffect(() => () => { if (template) URL.revokeObjectURL(template.url); }, [template]);

  // Re-render the preview whenever inputs change.
  useEffect(() => {
    if (!previewOn || !ready || !canvasRef.current) return;
    boundsRef.current = drawCertificate(canvasRef.current, template.img, sheet.data[0], activeLabels);
  }, [previewOn, ready, template, sheet, labels]);

  const handleTemplate = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { setTemplate(await loadImage(file)); }
    catch (err) { alert('Error loading template: ' + err.message); }
  };

  const handleSheet = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = await parseSheet(file);
      setSheet({ ...parsed, fileName: file.name });
      setSheetError('');
      setLabels(prev => {
        const kept = prev.map(l => (parsed.headers.includes(l.column) ? l : { ...l, column: '' }));
        return kept.length ? kept : [makeLabel({ column: parsed.headers[0] || '' })];
      });
    } catch (err) {
      setSheet(null);
      setSheetError(err.message);
    }
  };

  const updateLabel = (id, patch) => setLabels(prev => prev.map(l => (l.id === id ? { ...l, ...patch } : l)));
  const addLabel = () => setLabels(prev => [...prev, makeLabel({ yPosition: Math.min(95, 30 + prev.length * 15) })]);
  const removeLabel = (id) => setLabels(prev => prev.filter(l => l.id !== id));

  const saveSettings = () => {
    if (!labels.length) return alert('No labels to save');
    const settings = {
      version: 1,
      labels: labels.map(({ id, ...rest }) => rest),
      timestamp: new Date().toISOString(),
    };
    triggerDownload(new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' }), 'certificate-settings.json');
  };

  const loadSettings = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const settings = JSON.parse(await file.text());
      if (!Array.isArray(settings.labels)) throw new Error('Invalid settings file format');
      setLabels(settings.labels.map(l => makeLabel({
        column: l.column || '',
        fontSize: Number(l.fontSize) || 48,
        fontColor: l.fontColor || '#000000',
        fontFamily: FONTS.includes(l.fontFamily) ? l.fontFamily : 'Arial',
        xPosition: Number(l.xPosition) || 0,
        yPosition: Number(l.yPosition) || 0,
      })));
    } catch (err) {
      alert('Error loading settings: ' + err.message);
    }
  };

  // --- Drag labels on the preview ---
  const toCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const onPointerDown = (e) => {
    const { x, y } = toCanvasCoords(e);
    const hit = [...boundsRef.current].reverse()
      .find(b => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);
    if (!hit) return;
    dragRef.current = hit.id;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (dragRef.current === null) return;
    const canvas = canvasRef.current;
    const { x, y } = toCanvasCoords(e);
    const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
    updateLabel(dragRef.current, {
      xPosition: clamp((x / canvas.width) * 100),
      yPosition: clamp((y / canvas.height) * 100),
    });
  };

  const endDrag = () => { dragRef.current = null; };

  // --- Generate ---
  const generate = async () => {
    const filenameColumn = activeLabels[0].column;
    const rows = sheet.data.filter(row => cellText(row[filenameColumn]));
    const canvas = document.createElement('canvas');
    const zip = downloadMode === 'zip' ? new JSZip() : null;
    const usedNames = new Map();

    setProgress({ done: 0, total: rows.length });
    try {
      for (let i = 0; i < rows.length; i++) {
        drawCertificate(canvas, template.img, rows[i], activeLabels);
        const blob = await canvasToBlob(canvas);

        const base = sanitizeFilename(rows[i][filenameColumn]);
        const count = usedNames.get(base) || 0;
        usedNames.set(base, count + 1);
        const fileName = `${count ? `${base}_${count + 1}` : base}.png`;

        if (zip) {
          zip.file(fileName, blob);
        } else {
          triggerDownload(blob, fileName);
          await new Promise(r => setTimeout(r, 300)); // avoid browser blocking rapid downloads
        }
        setProgress({ done: i + 1, total: rows.length });
      }
      if (zip) triggerDownload(await zip.generateAsync({ type: 'blob' }), 'certificates.zip');
      alert(`${rows.length} certificate${rows.length === 1 ? '' : 's'} generated. Check your Downloads folder.`);
    } catch (err) {
      alert('Error generating certificates: ' + err.message);
    } finally {
      setTimeout(() => setProgress(null), 1500);
    }
  };

  const card = 'bg-white rounded-xl border border-gray-100 shadow-sm p-5';
  const btn = 'flex items-center gap-2 px-3 py-2 rounded-lg text-sm border border-gray-200 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed';
  const pct = progress ? Math.round((progress.done / Math.max(progress.total, 1)) * 100) : 0;

  return (
    <div>
      <PageHeader title="Certificate Generator" subtitle="Bulk-generate certificates from a template image and an Excel sheet" />

      {/* Step 1 & 2: uploads */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <div className={card}>
          <h3 className="font-semibold mb-3 flex items-center gap-2"><ImageIcon size={16} /> 1. Template Image</h3>
          <input type="file" accept="image/*" onChange={handleTemplate}
            className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:text-primary-700 hover:file:bg-primary-100" />
          {template && <img src={template.url} alt="Template preview" className="mt-3 max-h-48 rounded-lg border border-gray-100" />}
        </div>

        <div className={card}>
          <h3 className="font-semibold mb-3 flex items-center gap-2"><FileSpreadsheet size={16} /> 2. Excel / CSV File</h3>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleSheet}
            className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:text-primary-700 hover:file:bg-primary-100" />
          {sheet && (
            <div className="mt-3 text-sm text-gray-600 space-y-1">
              <div className="text-green-600 font-medium">✓ {sheet.fileName} loaded</div>
              <div>Rows: {sheet.data.length}</div>
              <div className="break-words">Columns: {sheet.headers.join(', ')}</div>
            </div>
          )}
          {sheetError && <div className="mt-3 text-sm text-red-600">✗ {sheetError}</div>}
        </div>
      </div>

      {/* Step 3: labels */}
      <div className={`${card} mb-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="font-semibold">3. Configure Labels</h3>
          <div className="flex flex-wrap gap-2">
            <button onClick={saveSettings} className={btn}><Save size={14} /> Save Settings</button>
            <button onClick={() => settingsInputRef.current.click()} className={btn}><FolderOpen size={14} /> Load Settings</button>
            <input ref={settingsInputRef} type="file" accept=".json" onChange={loadSettings} className="hidden" />
            <button onClick={addLabel} disabled={!sheet}
              className="flex items-center gap-2 bg-primary-600 text-white px-3 py-2 rounded-lg text-sm hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed">
              <Plus size={14} /> Add Label
            </button>
          </div>
        </div>

        {labels.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-6">Upload an Excel file to start adding labels.</p>
        )}

        <div className="space-y-3">
          {labels.map((label, i) => (
            <div key={label.id} className="border border-gray-100 rounded-lg p-4 bg-gray-50">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-gray-700">
                  Label {i + 1}{i === 0 && <span className="ml-2 text-xs text-gray-400">(used for file names)</span>}
                </span>
                <button onClick={() => removeLabel(label.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded">
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                <FormField label="Column">
                  <select value={label.column} onChange={e => updateLabel(label.id, { column: e.target.value })} className={selectCls}>
                    <option value="">Select column...</option>
                    {(sheet?.headers || []).map(h => <option key={h} value={h}>{h}</option>)}
                    {label.column && !sheet?.headers.includes(label.column) && <option value={label.column}>{label.column}</option>}
                  </select>
                </FormField>
                <FormField label="Font Size">
                  <input type="number" min={10} max={400} value={label.fontSize}
                    onChange={e => updateLabel(label.id, { fontSize: Number(e.target.value) || 10 })} className={inputCls} />
                </FormField>
                <FormField label="Font Color">
                  <input type="color" value={label.fontColor}
                    onChange={e => updateLabel(label.id, { fontColor: e.target.value })} className="h-[38px] w-full rounded-lg border border-gray-200 bg-white p-1" />
                </FormField>
                <FormField label="Font Family">
                  <select value={label.fontFamily} onChange={e => updateLabel(label.id, { fontFamily: e.target.value })} className={selectCls}>
                    {FONTS.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </FormField>
                <FormField label="X Position (%)">
                  <input type="number" min={0} max={100} value={label.xPosition}
                    onChange={e => updateLabel(label.id, { xPosition: Number(e.target.value) })} className={inputCls} />
                </FormField>
                <FormField label="Y Position (%)">
                  <input type="number" min={0} max={100} value={label.yPosition}
                    onChange={e => updateLabel(label.id, { yPosition: Number(e.target.value) })} className={inputCls} />
                </FormField>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4">
          <button onClick={() => setPreviewOn(true)} disabled={!ready} className={btn}>
            <Eye size={14} /> Preview First Certificate
          </button>
          {previewOn && ready && (
            <>
              <p className="text-xs text-gray-500 mt-3">Tip: drag labels on the preview to reposition them.</p>
              <canvas ref={canvasRef}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
                className="mt-2 max-w-full rounded-lg border-2 border-primary-500 cursor-grab active:cursor-grabbing touch-none" />
            </>
          )}
        </div>
      </div>

      {/* Step 4: generate */}
      <div className={card}>
        <h3 className="font-semibold mb-3">4. Generate</h3>
        <div className="space-y-2 mb-4 text-sm text-gray-700">
          <label className="flex items-center gap-2">
            <input type="radio" name="downloadMode" value="zip" checked={downloadMode === 'zip'} onChange={() => setDownloadMode('zip')} />
            Download as ZIP (faster, may trigger a security warning on Windows)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="downloadMode" value="individual" checked={downloadMode === 'individual'} onChange={() => setDownloadMode('individual')} />
            Download individually (no security warning, slower)
          </label>
        </div>
        <button onClick={generate} disabled={!ready || !!progress}
          className="flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed">
          <Download size={16} /> Generate All Certificates
        </button>
        {progress && (
          <div className="mt-4">
            <div className="h-3 w-full rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full bg-primary-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="text-xs text-gray-500 mt-1">{pct}% ({progress.done}/{progress.total})</div>
          </div>
        )}
      </div>
    </div>
  );
}
