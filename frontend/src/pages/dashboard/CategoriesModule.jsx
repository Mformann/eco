import { useState, useEffect, useCallback } from "react";
import { Plus, Edit2, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  reorderCategory,
} from "../../api/categories.js";
import {
  getSubcategories,
  createSubcategory,
  updateSubcategory,
  deleteSubcategory,
  reorderSubcategory,
} from "../../api/subcategories.js";
import usePageTitle from "../../hooks/usePageTitle";
import Modal from "../../components/ui/Modal";
import ImageUploader from "../../components/admin/ImageUploader";

export default function CategoriesModule() {
  usePageTitle("Categories");
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [selectedCatId, setSelectedCatId] = useState(null);
  const [loading, setLoading] = useState(true);

  const [catModal, setCatModal] = useState(null);
  const [subModal, setSubModal] = useState(null);
  const [catForm, setCatForm] = useState({ name: "", slug: "", image: "" });
  const [subForm, setSubForm] = useState({ name: "", slug: "", image: "" });
  const [saving, setSaving] = useState(false);
  const [deleteCatId, setDeleteCatId] = useState(null);
  const [deleteSubId, setDeleteSubId] = useState(null);

  const loadAll = useCallback(async () => {
    const [cats, subs] = await Promise.all([
      getCategories(),
      getSubcategories(),
    ]);
    setCategories(cats);
    setSubcategories(subs);
    setSelectedCatId((prev) => {
      if (prev && cats.some((c) => c.id === prev)) return prev;
      return cats[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    loadAll().finally(() => setLoading(false));
  }, [loadAll]);

  async function moveCategory(cat, direction) {
    const list = categories;
    const idx = list.findIndex((c) => c.id === cat.id);
    if (idx === -1) return;
    if (direction === "up" && idx === 0) return;
    if (direction === "down" && idx === list.length - 1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    // Optimistic swap
    const next = list.slice();
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    setCategories(next);
    try {
      await reorderCategory(cat.id, direction);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to reorder category");
      loadAll();
    }
  }

  async function moveSubcategory(sub, direction) {
    const scoped = subcategories.filter((s) => s.categoryId === sub.categoryId);
    const idx = scoped.findIndex((s) => s.id === sub.id);
    if (idx === -1) return;
    if (direction === "up" && idx === 0) return;
    if (direction === "down" && idx === scoped.length - 1) return;
    const swapId = scoped[direction === "up" ? idx - 1 : idx + 1].id;
    // Optimistic: swap the two items in the global subcategories array
    setSubcategories((prev) => {
      const a = prev.findIndex((s) => s.id === sub.id);
      const b = prev.findIndex((s) => s.id === swapId);
      if (a === -1 || b === -1) return prev;
      const next = prev.slice();
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
    try {
      await reorderSubcategory(sub.id, direction);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to reorder subcategory");
      loadAll();
    }
  }

  function openAddCategory() {
    setCatForm({ name: "", slug: "", image: "" });
    setCatModal("add");
  }
  function openEditCategory(cat) {
    setCatForm({ name: cat.name, slug: cat.slug, image: cat.image });
    setCatModal(cat);
  }

  async function saveCategory() {
    if (!catForm.name) return;
    setSaving(true);
    try {
      if (catModal === "add") {
        const newCat = await createCategory({
          name: catForm.name,
          image: catForm.image,
        });
        setCategories((prev) => [...prev, newCat]);
      } else {
        const updated = await updateCategory(catModal.id, {
          name: catForm.name,
          image: catForm.image,
          slug: catForm.slug,
        });
        setCategories((prev) =>
          prev.map((c) => (c.id === catModal.id ? updated : c)),
        );
      }
      setCatModal(null);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to save category");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteCategory() {
    try {
      await deleteCategory(deleteCatId);
      setCategories((prev) => prev.filter((c) => c.id !== deleteCatId));
      setSubcategories((prev) =>
        prev.filter((s) => s.categoryId !== deleteCatId),
      );
      if (selectedCatId === deleteCatId) setSelectedCatId(null);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete category");
    } finally {
      setDeleteCatId(null);
    }
  }

  function openAddSubcategory() {
    setSubForm({ name: "", slug: "", image: "" });
    setSubModal("add");
  }
  function openEditSubcategory(sub) {
    setSubForm({ name: sub.name, slug: sub.slug, image: sub.image });
    setSubModal(sub);
  }

  async function saveSubcategory() {
    if (!subForm.name) return;
    setSaving(true);
    try {
      if (subModal === "add") {
        const newSub = await createSubcategory({
          name: subForm.name,
          image: subForm.image,
          categoryId: selectedCatId,
        });
        setSubcategories((prev) => [...prev, newSub]);
        setCategories((prev) =>
          prev.map((c) =>
            c.id === selectedCatId
              ? { ...c, subcategoryCount: c.subcategoryCount + 1 }
              : c,
          ),
        );
      } else {
        const updated = await updateSubcategory(subModal.id, {
          name: subForm.name,
          image: subForm.image,
          slug: subForm.slug,
        });
        setSubcategories((prev) =>
          prev.map((s) => (s.id === subModal.id ? updated : s)),
        );
      }
      setSubModal(null);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to save subcategory");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteSubcategory() {
    const sub = subcategories.find((s) => s.id === deleteSubId);
    try {
      await deleteSubcategory(deleteSubId);
      setSubcategories((prev) => prev.filter((s) => s.id !== deleteSubId));
      if (sub) {
        setCategories((prev) =>
          prev.map((c) =>
            c.id === sub.categoryId
              ? { ...c, subcategoryCount: Math.max(0, c.subcategoryCount - 1) }
              : c,
          ),
        );
      }
    } catch (err) {
      alert(err.response?.data?.error || "Failed to delete subcategory");
    } finally {
      setDeleteSubId(null);
    }
  }

  const selectedCategory = categories.find((c) => c.id === selectedCatId);
  const filteredSubs = subcategories.filter(
    (s) => s.categoryId === selectedCatId,
  );

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Categories</h1>
          <p className="text-gray-500 text-sm mt-1">
            {categories.length} categories, {subcategories.length} subcategories
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Categories</h2>
            <button
              onClick={openAddCategory}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-blue text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          <ul>
            {categories.map((cat, idx) => (
              <li
                key={cat.id}
                className={`flex items-center gap-3 px-5 py-3 cursor-pointer border-b border-gray-50 hover:bg-gray-50 transition-colors ${selectedCatId === cat.id ? "bg-blue-50 border-l-4 border-l-brand-blue" : ""}`}
                onClick={() => setSelectedCatId(cat.id)}
              >
                <div className="flex flex-col -my-1 flex-shrink-0">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveCategory(cat, "up");
                    }}
                    className="p-0.5 text-gray-400 hover:text-brand-blue disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === categories.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveCategory(cat, "down");
                    }}
                    className="p-0.5 text-gray-400 hover:text-brand-blue disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
                {cat.image ? (
                  <img
                    src={cat.image}
                    alt=""
                    onError={(e) => {
                      e.target.style.display = "none";
                      e.target.nextSibling.style.display = "flex";
                    }}
                    className="w-10 h-10 rounded-lg object-cover bg-gray-100 flex-shrink-0"
                  />
                ) : null}
                <div
                  className={`w-10 h-10 rounded-lg bg-gray-100 flex-shrink-0 items-center justify-center text-gray-400 text-xs font-bold ${cat.image ? "hidden" : "flex"}`}
                >
                  {cat.name[0]?.toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">
                    {cat.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {cat.subcategoryCount} subcategories
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditCategory(cat);
                    }}
                    className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteCatId(cat.id);
                    }}
                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Subcategories */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">
              {selectedCategory
                ? `${selectedCategory.name} — Subcategories`
                : "Subcategories"}
            </h2>
            <button
              onClick={openAddSubcategory}
              disabled={!selectedCatId}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-orange text-white text-xs font-semibold rounded-lg hover:bg-orange-600 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          {!selectedCatId ? (
            <div className="px-5 py-10 text-center text-gray-400 text-sm">
              Select a category to view its subcategories
            </div>
          ) : filteredSubs.length === 0 ? (
            <div className="px-5 py-10 text-center text-gray-400 text-sm">
              No subcategories yet. Click &quot;Add&quot; to create one.
            </div>
          ) : (
            <ul>
              {filteredSubs.map((sub, idx) => (
                <li
                  key={sub.id}
                  className="flex items-center gap-3 px-5 py-3 border-b border-gray-50 hover:bg-gray-50"
                >
                  <div className="flex flex-col -my-1 flex-shrink-0">
                    <button
                      type="button"
                      aria-label="Move up"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSubcategory(sub, "up");
                      }}
                      className="p-0.5 text-gray-400 hover:text-brand-blue disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move down"
                      disabled={idx === filteredSubs.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSubcategory(sub, "down");
                      }}
                      className="p-0.5 text-gray-400 hover:text-brand-blue disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                  {sub.image ? (
                    <img
                      src={sub.image}
                      alt=""
                      onError={(e) => {
                        e.target.style.display = "none";
                        e.target.nextSibling.style.display = "flex";
                      }}
                      className="w-10 h-10 rounded-lg object-cover bg-gray-100 flex-shrink-0"
                    />
                  ) : null}
                  <div
                    className={`w-10 h-10 rounded-lg bg-gray-100 flex-shrink-0 items-center justify-center text-gray-400 text-xs font-bold ${sub.image ? "hidden" : "flex"}`}
                  >
                    {sub.name[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {sub.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {sub.productCount} products
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => openEditSubcategory(sub)}
                      className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteSubId(sub.id)}
                      className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Category Modal */}
      {catModal !== null && (
        <Modal
          isOpen={true}
          title={catModal === "add" ? "Add Category" : "Edit Category"}
          onClose={() => setCatModal(null)}
          size="sm"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Name *
              </label>
              <input
                type="text"
                value={catForm.name}
                onChange={(e) =>
                  setCatForm((p) => ({ ...p, name: e.target.value }))
                }
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </div>
            {catModal !== "add" && catForm.slug && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Slug
                </label>
                <input
                  type="text"
                  value={catForm.slug}
                  onChange={(e) =>
                    setCatForm((p) => ({ ...p, slug: e.target.value }))
                  }
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-blue font-mono"
                />
              </div>
            )}
            <ImageUploader
              value={catForm.image}
              onChange={(url) => setCatForm((p) => ({ ...p, image: url }))}
              label="Category Image"
            />
            <details className="group">
              <summary className="text-xs font-medium text-gray-500 cursor-pointer hover:text-gray-700 list-none">or paste an external URL</summary>
              <input
                type="url"
                value={catForm.image}
                onChange={(e) => setCatForm((p) => ({ ...p, image: e.target.value }))}
                placeholder="https://..."
                className="mt-2 w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </details>
            <div className="flex gap-3 justify-end pt-2">
              <button
                onClick={() => setCatModal(null)}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={saveCategory}
                disabled={!catForm.name || saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:bg-blue-800 disabled:opacity-40"
              >
                {saving
                  ? "Saving…"
                  : catModal === "add"
                    ? "Add Category"
                    : "Save Changes"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Subcategory Modal */}
      {subModal !== null && (
        <Modal
          isOpen={true}
          title={subModal === "add" ? "Add Subcategory" : "Edit Subcategory"}
          onClose={() => setSubModal(null)}
          size="sm"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Name *
              </label>
              <input
                type="text"
                value={subForm.name}
                onChange={(e) =>
                  setSubForm((p) => ({ ...p, name: e.target.value }))
                }
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </div>
            {subModal !== "add" && subForm.slug && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Slug
                </label>
                <input
                  type="text"
                  value={subForm.slug}
                  onChange={(e) =>
                    setSubForm((p) => ({ ...p, slug: e.target.value }))
                  }
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-blue font-mono"
                />
              </div>
            )}
            <ImageUploader
              value={subForm.image}
              onChange={(url) => setSubForm((p) => ({ ...p, image: url }))}
              label="Subcategory Image"
            />
            <details className="group">
              <summary className="text-xs font-medium text-gray-500 cursor-pointer hover:text-gray-700 list-none">or paste an external URL</summary>
              <input
                type="url"
                value={subForm.image}
                onChange={(e) => setSubForm((p) => ({ ...p, image: e.target.value }))}
                placeholder="https://..."
                className="mt-2 w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </details>
            <div className="flex gap-3 justify-end pt-2">
              <button
                onClick={() => setSubModal(null)}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={saveSubcategory}
                disabled={!subForm.name || saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:bg-blue-800 disabled:opacity-40"
              >
                {saving
                  ? "Saving…"
                  : subModal === "add"
                    ? "Add Subcategory"
                    : "Save Changes"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Category Confirmation */}
      {deleteCatId && (
        <Modal
          isOpen={true}
          title="Delete Category"
          onClose={() => setDeleteCatId(null)}
          size="sm"
        >
          <p className="text-sm text-gray-600 mb-6">
            Are you sure you want to delete{" "}
            <strong>
              {categories.find((c) => c.id === deleteCatId)?.name}
            </strong>
            ? This will also remove all its subcategories.
          </p>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => setDeleteCatId(null)}
              className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              onClick={confirmDeleteCategory}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-500 rounded-lg hover:bg-red-600"
            >
              Delete
            </button>
          </div>
        </Modal>
      )}

      {/* Delete Subcategory Confirmation */}
      {deleteSubId && (
        <Modal
          isOpen={true}
          title="Delete Subcategory"
          onClose={() => setDeleteSubId(null)}
          size="sm"
        >
          <p className="text-sm text-gray-600 mb-6">
            Are you sure you want to delete{" "}
            <strong>
              {subcategories.find((s) => s.id === deleteSubId)?.name}
            </strong>
            ?
          </p>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => setDeleteSubId(null)}
              className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              onClick={confirmDeleteSubcategory}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-500 rounded-lg hover:bg-red-600"
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
