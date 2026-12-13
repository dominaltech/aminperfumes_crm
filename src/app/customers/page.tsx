"use client";

import React, { useMemo, useState } from "react";
import { Edit3, Lock, Plus, Search, Trash2, User, X } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatINR } from "@/lib/format";
import { CustomerRecord } from "@/lib/types";

export default function CrmCustomersPage() {
  const {
    isAdmin,
    permissions,
    showTotalSales,
    customers,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    showToast,
  } = useCrmState();

  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email ?? "").toLowerCase().includes(q)
    );
  }, [customers, query]);

  if (!isAdmin && !permissions.canViewCustomers) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#0A0A0B]" />
        <p className="mt-2 font-serif text-xl font-bold">
          Customers Restricted
        </p>
        <p className="mt-1 text-neutral-500">
          Customer directory access is restricted by Admin Settings.
        </p>
      </div>
    );
  }

  const openCreate = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setEmail("");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email ?? "");
    setNotes(c.notes ?? "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateCustomer(editing.id, { name, phone, email, notes });
      } else {
        await createCustomer({ name, phone, email, notes });
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save customer");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: CustomerRecord) => {
    try {
      await deleteCustomer(c.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Cannot delete customer");
    }
  };

  return (
    <div className="space-y-4">
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-white">
        <div>
          <h1 className="font-serif text-2xl font-bold">Boutique Customers</h1>
          <p className="text-xs text-neutral-300">
            Create, update, and look up customer profiles synced to Supabase
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold uppercase text-[#0A0A0B] hover:bg-neutral-200"
        >
          <Plus className="h-3.5 w-3.5" /> Add Customer
        </button>
      </div>

      <div className="rounded-xl border border-black/10 bg-white p-3.5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer by name, mobile number, or email..."
            className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-10 text-center text-xs text-neutral-500">
          No customer profiles found.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-black/10 bg-white p-4 text-xs shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-neutral-50 text-[#0A0A0B]">
                    <User className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-serif text-base font-bold">{c.name}</p>
                    <p className="font-mono text-[11px] text-neutral-600">
                      {c.phone}
                      {c.email ? ` · ${c.email}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    aria-label={`Edit ${c.name}`}
                    className="rounded-lg border border-black/15 p-1.5 text-neutral-700 hover:border-black hover:text-black"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(c)}
                      aria-label={`Delete ${c.name}`}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {c.notes && (
                <p className="mt-2 rounded bg-neutral-50 px-2.5 py-1.5 text-[11px] text-neutral-600">
                  {c.notes}
                </p>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-black/10 pt-2.5 text-[11px]">
                <span className="font-semibold text-neutral-600">
                  Total Visits: {c.visitsCount}
                </span>
                <span className="font-bold text-[#0A0A0B]">
                  {showTotalSales && c.totalSpend != null
                    ? `Spend: ${formatINR(c.totalSpend)}`
                    : "Spend Hidden"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md space-y-4 rounded-2xl border border-black/10 bg-white p-5 text-xs text-[#0A0A0B] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h2 className="font-serif text-xl font-bold">
                {editing ? "Edit Customer" : "Add New Customer"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="font-semibold text-neutral-700">Full Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Customer full name"
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="font-semibold text-neutral-700">
                10-digit Mobile Number
              </label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9820123456"
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="font-semibold text-neutral-700">
                Email (optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="font-semibold text-neutral-700">
                Fragrance Preference / Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Loves aged Assam oud, prefers 12ml attar bottles..."
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-xs outline-none focus:border-black"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#0A0A0B] py-3 font-bold uppercase tracking-wider text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? "Saving..." : editing ? "Update Customer" : "Save Customer"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

