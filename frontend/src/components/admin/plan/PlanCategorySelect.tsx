"use client";

import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Plus, Loader2, Trash2, Edit2 } from "lucide-react";
import { useTranslations } from 'next-intl';
import { useAdminPlanCategories, type PlanCategory } from '@/hooks/admin/plan';

export function PlanCategorySelect({
  value,
  onChange,
  initialCategories,
}: {
  value: string;
  onChange: (v: string) => void;
  initialCategories?: PlanCategory[];
}) {
  const t = useTranslations('Admin.plan');
  const tCommon = useTranslations('Common');
  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [newCat, setNewCat] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const {
    categories,
    loading,
    createCategory,
    renameCategory,
    deleteCategory,
  } = useAdminPlanCategories(initialCategories);

  useEffect(() => {
    const clickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsCreating(false);
        setEditingId(null);
      }
    };
    document.addEventListener('mousedown', clickOutside);
    return () => document.removeEventListener('mousedown', clickOutside);
  }, []);

  const handleCreate = async () => {
    if (!newCat.trim()) return;
    const created = await createCategory(newCat.trim());
    if (created) {
      onChange(created.id);
      setNewCat('');
      setIsCreating(false);
      setIsOpen(false);
    }
  };

  const handleRename = async (id: string) => {
    if (!editVal.trim()) return;
    const ok = await renameCategory(id, editVal.trim());
    if (ok) {
      setEditingId(null);
      setEditVal('');
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const ok = await deleteCategory(id);
    if (ok && value === id) {
      onChange('');
    }
  };

  const selectedCat = categories.find((c) => c.id === value);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => !isCreating && !editingId && setIsOpen(!isOpen)}
        className={`group flex h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-line-subtle bg-surface-5 px-4 text-sm text-fg-secondary transition-colors hover:border-[#FF5722]/50 hover:bg-surface-card hover:text-foreground focus:outline-none ${
          isOpen ? 'border-[#FF5722]/60 text-foreground' : ''
        }`}
      >
        <span className="truncate">{selectedCat ? selectedCat.name : <span className="text-fg-dim">{t('selectCategory')}</span>}</span>
        <ChevronDown size={14} className={`text-fg-dim shrink-0 transition-transform group-hover:text-foreground ${isOpen ? 'rotate-180 text-foreground' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute z-50 top-[calc(100%+4px)] left-0 w-full border border-line rounded-lg bg-surface-3 p-1 shadow-xl max-h-64 overflow-y-auto">
          {!isCreating && !editingId ? (
            <div className="flex flex-col gap-1">
              {categories.map((c) => (
                <div 
                  key={c.id}
                  onClick={() => { onChange(c.id); setIsOpen(false); }}
                  className={`flex items-center justify-between w-full px-2.5 py-2 rounded text-sm transition-colors cursor-pointer group ${c.id === value ? 'bg-foreground/10 text-foreground' : 'text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="truncate">{c.name}</span>
                    <span className="text-xs px-1.5 py-0.5 rounded-md bg-foreground/[0.04] text-fg-dim">{c.planCount} {t('plans')}</span>
                  </div>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={(e) => { e.stopPropagation(); setEditingId(c.id); setEditVal(c.name); }}
                      className="text-fg-dim hover:text-fg-secondary transition-colors bg-transparent border border-line rounded-lg"
                      title={t('rename')}
                    >
                      <Edit2 size={13} />
                    </button>
                    {c.planCount === 0 && (
                      <button 
                        onClick={(e) => handleDelete(e, c.id)}
                        className="text-fg-dim hover:text-[#ef4444] transition-colors"
                        title={tCommon('delete')}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {categories.length === 0 && (
                <div className="px-2 py-2 text-xs text-fg-dim italic">{t('noCategoriesFound')}</div>
              )}
              <div className="h-[1px] bg-foreground/[0.06] my-1" />
              <div 
                onClick={() => { setIsCreating(true); }}
                className="flex items-center gap-2 w-full px-2.5 py-2 rounded text-sm transition-colors hover:bg-foreground/10 text-foreground/50 hover:text-foreground cursor-pointer mt-1"
              >
                <Plus size={14} /> {t('createNewCategory')}
              </div>
            </div>
          ) : isCreating ? (
            <div className="p-2 bg-surface-3 flex flex-col gap-2">
              <input 
                autoFocus
                value={newCat}
                onChange={e => setNewCat(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
                placeholder={t('newCategoryName')}
                className="w-full h-8 rounded-md border border-line-subtle bg-surface-1 px-2 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/50 transition-colors"
              />
              <div className="flex gap-2">
                <button 
                  onClick={handleCreate}
                  disabled={loading || !newCat.trim()}
                  className="flex-1 h-7 bg-[#FF5722] text-white text-xs font-medium rounded-md flex justify-center items-center hover:bg-[#F4511E] transition-colors disabled:opacity-50"
                >
                  {loading ? <Loader2 size={12} className="animate-spin" /> : tCommon('save')}
                </button>
                <button 
                  onClick={() => { setIsCreating(false); setNewCat(''); }}
                  disabled={loading}
                  className="flex-1 h-7 bg-surface-card border border-line-subtle text-fg-secondary text-xs font-medium rounded-md hover:bg-surface-strong transition-colors"
                >
                  {tCommon('cancel')}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-2 bg-surface-3 flex flex-col gap-2">
              <div className="text-xs text-fg-dim px-1">{t('renameCategory')}</div>
              <input 
                autoFocus
                value={editVal}
                onChange={e => setEditVal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleRename(editingId!)}
                placeholder={t('categoryName')}
                className="w-full h-8 rounded-md border border-line-subtle bg-surface-1 px-2 text-sm text-fg-secondary outline-none focus:border-[#FF5722]/50 transition-colors"
              />
              <div className="flex gap-2">
                <button 
                  onClick={() => handleRename(editingId!)}
                  disabled={loading || !editVal.trim()}
                  className="flex-1 h-7 bg-[#FF5722] text-white text-xs font-medium rounded-md flex justify-center items-center hover:bg-[#F4511E] transition-colors disabled:opacity-50"
                >
                  {loading ? <Loader2 size={12} className="animate-spin" /> : tCommon('save')}
                </button>
                <button 
                  onClick={() => { setEditingId(null); setEditVal(''); }}
                  disabled={loading}
                  className="flex-1 h-7 bg-surface-card border border-line-subtle text-fg-secondary text-xs font-medium rounded-md hover:bg-surface-strong transition-colors"
                >
                  {tCommon('cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
