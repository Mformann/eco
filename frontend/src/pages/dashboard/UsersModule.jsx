import { useState, useEffect, useCallback } from 'react';
import { Plus, Save, X, Edit2, Trash2, Search, ChevronLeft, ChevronRight, Briefcase } from 'lucide-react';
import { getUsers, updateUser, deleteUser, inviteUser } from '../../api/users.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';

function roleBadgeVariant(role) {
  return role === 'admin' ? 'danger' : role === 'editor' ? 'info' : 'default';
}

function Initials({ name }) {
  const parts = name.split(' ');
  const initials = parts.map(p => p[0]).join('').toUpperCase().slice(0, 2);
  return (
    <div className="w-9 h-9 rounded-full bg-brand-blue flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
      {initials}
    </div>
  );
}

export default function UsersModule() {
  usePageTitle('Users');
  const [userList, setUserList] = useState([]);
  const [adminList, setAdminList] = useState([]); // for account manager dropdown
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [filterIsB2B, setFilterIsB2B] = useState('');
  const limit = 20;

  const [editingId, setEditingId] = useState(null);
  const [editingData, setEditingData] = useState({});
  const [saving, setSaving] = useState(false);

  const [addingNew, setAddingNew] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', role: 'editor' });

  const fetchUsers = useCallback(async (searchVal, pageVal, isB2B) => {
    try {
      const params = { page: pageVal || 1, limit };
      if (searchVal) params.search = searchVal;
      if (isB2B) params.isB2B = isB2B;
      const data = await getUsers(params);
      setUserList(data.users);
      setTotal(data.total);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  // Pull the list of admins once — used to populate the account manager dropdown.
  const fetchAdmins = useCallback(async () => {
    try {
      const data = await getUsers({ role: 'admin', limit: 100 });
      setAdminList(data.users || []);
    } catch {
      // Silent — dropdown falls back to empty state, UI still functional
    }
  }, []);

  useEffect(() => { fetchUsers('', 1, ''); fetchAdmins(); }, [fetchUsers, fetchAdmins]);

  // Debounced search — resets to page 1
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      fetchUsers(search, 1, filterIsB2B);
    }, 300);
    return () => clearTimeout(t);
  }, [search, filterIsB2B, fetchUsers]);

  function startEdit(user) {
    setEditingId(user.id);
    setEditingData({
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      isB2B: !!user.isB2B,
      accountManagerId: user.accountManagerId || '',
    });
    setError('');
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingData({});
  }

  async function saveEdit() {
    setSaving(true);
    setError('');
    try {
      // Only send fields the admin can change; accountManagerId becomes null when cleared.
      const payload = {
        name: editingData.name,
        email: editingData.email,
        role: editingData.role,
        status: editingData.status,
        isB2B: editingData.isB2B,
        accountManagerId: editingData.isB2B ? (editingData.accountManagerId || null) : null,
      };
      await updateUser(editingId, payload);
      setEditingId(null);
      setEditingData({});
      await fetchUsers(search, page, filterIsB2B);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update user');
    } finally {
      setSaving(false);
    }
  }

  function updateEditing(field, value) {
    setEditingData(prev => ({ ...prev, [field]: value }));
  }

  function updateNew(field, value) {
    setNewUser(prev => ({ ...prev, [field]: value }));
  }

  async function saveNew() {
    if (!newUser.name || !newUser.email) {
      setError('Name and email are required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await inviteUser(newUser);
      setAddingNew(false);
      setNewUser({ name: '', email: '', role: 'editor' });
      await fetchUsers(search, page, filterIsB2B);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to invite user');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this user permanently? This cannot be undone.')) return;
    setError('');
    try {
      await deleteUser(id);
      await fetchUsers(search, page, filterIsB2B);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete user');
    }
  }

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
          <h1 className="text-2xl font-bold text-gray-900">Users</h1>
          <p className="text-gray-500 text-sm mt-1">{total} users total</p>
        </div>
        <button
          onClick={() => { setAddingNew(true); setError(''); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
        >
          <Plus className="h-4 w-4" /> Invite User
        </button>
      </div>

      {/* Search + filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>
        <select
          value={filterIsB2B}
          onChange={(e) => setFilterIsB2B(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="">All users</option>
          <option value="true">B2B only</option>
          <option value="false">Non-B2B</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-5 py-3 font-medium text-gray-500">User</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Email</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Role</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">B2B</th>
                <th className="text-center px-5 py-3 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* New user row */}
              {addingNew && (
                <tr className="border-b border-blue-100 bg-blue-50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-gray-200 flex-shrink-0" />
                      <input
                        autoFocus
                        type="text"
                        placeholder="Full name"
                        value={newUser.name}
                        onChange={e => updateNew('name', e.target.value)}
                        className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue w-full"
                      />
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <input
                      type="email"
                      placeholder="email@example.com"
                      value={newUser.email}
                      onChange={e => updateNew('email', e.target.value)}
                      className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue w-full"
                    />
                  </td>
                  <td className="px-5 py-3">
                    <select
                      value={newUser.role}
                      onChange={e => updateNew('role', e.target.value)}
                      className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                    >
                      <option value="admin">Admin</option>
                      <option value="editor">Editor</option>
                    </select>
                  </td>
                  <td className="px-5 py-3">
                    <span className="text-xs text-gray-400 italic">Set via invite</span>
                  </td>
                  <td className="px-5 py-3" />
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-center gap-2">
                      <button onClick={saveNew} disabled={saving} className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg disabled:opacity-50">
                        <Save className="h-4 w-4" />
                      </button>
                      <button onClick={() => setAddingNew(false)} className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {userList.map(user => {
                const isEditing = editingId === user.id;
                return (
                  <tr key={user.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors align-top">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Initials name={user.name} />
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingData.name}
                            onChange={e => updateEditing('name', e.target.value)}
                            className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                          />
                        ) : (
                          <span className="font-medium text-gray-900">{user.name}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-gray-500">
                      {isEditing ? (
                        <input
                          type="email"
                          value={editingData.email}
                          onChange={e => updateEditing('email', e.target.value)}
                          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                        />
                      ) : user.email}
                    </td>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <select
                          value={editingData.role}
                          onChange={e => updateEditing('role', e.target.value)}
                          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                        >
                          <option value="admin">Admin</option>
                          <option value="editor">Editor</option>
                          <option value="customer">Customer</option>
                        </select>
                      ) : (
                        <Badge variant={roleBadgeVariant(user.role)} className="capitalize">{user.role}</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <select
                          value={editingData.status}
                          onChange={e => updateEditing('status', e.target.value)}
                          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                        </select>
                      ) : (
                        <Badge variant={user.status === 'active' ? 'success' : 'warning'}>{user.status}</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {isEditing ? (
                        <div className="space-y-2 min-w-[200px]">
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={!!editingData.isB2B}
                              onChange={(e) => updateEditing('isB2B', e.target.checked)}
                              className="h-4 w-4 text-brand-blue rounded"
                            />
                            <span className="text-gray-700">B2B Partner</span>
                          </label>
                          {editingData.isB2B && (
                            <select
                              value={editingData.accountManagerId || ''}
                              onChange={(e) => updateEditing('accountManagerId', e.target.value)}
                              className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-brand-blue"
                            >
                              <option value="">— No account manager —</option>
                              {adminList
                                .filter((a) => a.id !== user.id) // a user can't manage themselves
                                .map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name} ({a.email})
                                  </option>
                                ))}
                            </select>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs">
                          {user.isB2B ? (
                            <>
                              <Badge variant="info">B2B</Badge>
                              {user.accountManager && (
                                <p className="text-[11px] text-gray-500 mt-1 flex items-center gap-1">
                                  <Briefcase className="h-3 w-3" />
                                  {user.accountManager.name}
                                </p>
                              )}
                            </>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-center gap-2">
                        {isEditing ? (
                          <>
                            <button onClick={saveEdit} disabled={saving} className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg disabled:opacity-50">
                              <Save className="h-4 w-4" />
                            </button>
                            <button onClick={cancelEdit} className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg">
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => startEdit(user)}
                              className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(user.id)}
                              className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                              title="Delete user"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {userList.length === 0 && !addingNew && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                    {search ? 'No users match your search.' : 'No users found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">
            Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { const p = page - 1; setPage(p); fetchUsers(search, p, filterIsB2B); }}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm text-gray-700 font-medium px-2">
              Page {page} of {Math.ceil(total / limit)}
            </span>
            <button
              onClick={() => { const p = page + 1; setPage(p); fetchUsers(search, p, filterIsB2B); }}
              disabled={page >= Math.ceil(total / limit)}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
