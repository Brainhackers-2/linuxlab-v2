'use client';

import React, { useState } from 'react';
import { Delete, Copy, Check } from 'lucide-react';

interface UbuntuCalculatorProps {
  gnomeDark: boolean;
}

function safeEvaluateExpression(expr: string): string {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, String(Math.PI))
    .replace(/\^/g, '**')
    .replace(/√\(([^)]+)\)/g, 'Math.sqrt($1)')
    .replace(/sin\(([^)]+)\)/g, 'Math.sin(($1) * Math.PI / 180)')
    .replace(/cos\(([^)]+)\)/g, 'Math.cos(($1) * Math.PI / 180)')
    .replace(/tan\(([^)]+)\)/g, 'Math.tan(($1) * Math.PI / 180)')
    .replace(/log\(([^)]+)\)/g, 'Math.log10($1)')
    .replace(/ln\(([^)]+)\)/g, 'Math.log($1)');

  if (!/^[0-9+\-*/().%\sMathsqrtincostalogPIE]+$/.test(cleaned)) {
    throw new Error('Expression invalide');
  }
  const fn = new Function(`"use strict"; return (${cleaned});`);
  const res = fn();
  if (typeof res !== 'number' || !Number.isFinite(res)) {
    throw new Error('Erreur mathématique');
  }
  return Number.isInteger(res) ? String(res) : String(Number(res.toFixed(10)));
}

export default function UbuntuCalculator({ gnomeDark }: UbuntuCalculatorProps) {
  const [expression, setExpression] = useState<string>('');
  const [result, setResult] = useState<string>('0');
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);
  const [scientific, setScientific] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const appendToken = (token: string) => {
    setExpression((prev) => prev + token);
  };

  const handleCompute = () => {
    if (!expression.trim()) return;
    try {
      const out = safeEvaluateExpression(expression);
      setResult(out);
      setHistory((prev) => [{ expr: expression, res: out }, ...prev].slice(0, 12));
      setExpression(out);
    } catch {
      setResult('Erreur');
    }
  };

  const handleClear = () => {
    setExpression('');
    setResult('0');
  };

  const handleBackspace = () => {
    setExpression((prev) => prev.slice(0, -1));
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const surfaceCls = gnomeDark ? 'bg-[#222222] text-slate-100' : 'bg-slate-50 text-slate-900';
  const btnCls = gnomeDark
    ? 'bg-[#333333] hover:bg-[#3f3f3f] text-slate-100 border-[#424242]'
    : 'bg-white hover:bg-slate-100 text-slate-900 border-slate-200';
  const opBtnCls = gnomeDark
    ? 'bg-[#2c2c2c] hover:bg-[#3a3a3a] text-[#ff865c] border-[#424242]'
    : 'bg-orange-50 hover:bg-orange-100 text-[#E95420] border-orange-200';

  const standardButtons = [
    ['C', '(', ')', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['0', '.', '%', '='],
  ];

  return (
    <div
      className={`flex h-full min-h-0 flex-col justify-between p-3 space-y-2.5 ${surfaceCls}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === '=') {
          e.preventDefault();
          handleCompute();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleBackspace();
        } else if (e.key === 'Escape') {
          handleClear();
        } else if (/^[0-9.+\-*/()%]$/.test(e.key)) {
          appendToken(e.key);
        }
      }}
      tabIndex={0}
    >
      {/* Mode Toggle + History */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-black/15 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setScientific(false)}
            className={`rounded-md px-2.5 py-1 font-semibold ${
              !scientific ? 'bg-[#E95420] text-white' : 'opacity-75'
            }`}
          >
            Standard
          </button>
          <button
            type="button"
            onClick={() => setScientific(true)}
            className={`rounded-md px-2.5 py-1 font-semibold ${
              scientific ? 'bg-[#E95420] text-white' : 'opacity-75'
            }`}
          >
            Scientifique
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md border border-current/15 px-2 py-1 text-[11px] opacity-80 hover:opacity-100"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copié' : 'Copier'}</span>
        </button>
      </div>

      {/* Display */}
      <div
        className={`rounded-xl border p-3 text-right ${
          gnomeDark ? 'border-[#383838] bg-[#181818]' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="min-h-[18px] truncate font-mono text-xs opacity-60">
          {expression || '0'}
        </div>
        <div className="mt-1 truncate font-mono text-2xl font-bold tabular-nums">
          {result}
        </div>
      </div>

      {/* History Strip */}
      {history.length > 0 && (
        <div className="terminal-scroll flex gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          {history.slice(0, 5).map((item, idx) => (
            <button
              key={`${item.expr}-${idx}`}
              type="button"
              onClick={() => setExpression(item.res)}
              className="shrink-0 rounded-md border border-current/15 px-2 py-0.5 font-mono opacity-75 hover:opacity-100"
            >
              {item.expr} = {item.res}
            </button>
          ))}
        </div>
      )}

      {/* Scientific Row */}
      {scientific && (
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: 'sin', val: 'sin(' },
            { label: 'cos', val: 'cos(' },
            { label: 'tan', val: 'tan(' },
            { label: '√', val: '√(' },
            { label: 'log', val: 'log(' },
            { label: 'ln', val: 'ln(' },
            { label: 'x²', val: '^2' },
            { label: 'π', val: 'π' },
          ].map((fn) => (
            <button
              key={fn.label}
              type="button"
              onClick={() => appendToken(fn.val)}
              className={`rounded-lg border py-1.5 font-mono text-xs font-semibold transition-colors ${opBtnCls}`}
            >
              {fn.label}
            </button>
          ))}
        </div>
      )}

      {/* Keypad */}
      <div className="grid grid-cols-4 gap-1.5">
        {standardButtons.flat().map((btn) => {
          const isEquals = btn === '=';
          const isOp = ['÷', '×', '−', '+', '%', '(', ')'].includes(btn);
          const isClear = btn === 'C';
          return (
            <button
              key={btn}
              type="button"
              onClick={() => {
                if (isClear) handleClear();
                else if (isEquals) handleCompute();
                else appendToken(btn);
              }}
              className={`rounded-lg border py-2.5 font-mono text-sm font-semibold transition-colors ${
                isEquals
                  ? 'border-[#E95420] bg-[#E95420] text-white hover:bg-[#d84817]'
                  : isClear
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                    : isOp
                      ? opBtnCls
                      : btnCls
              }`}
            >
              {btn}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleBackspace}
        className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium ${btnCls}`}
      >
        <Delete className="h-3.5 w-3.5" />
        <span>Effacer le dernier caractère</span>
      </button>
    </div>
  );
}
