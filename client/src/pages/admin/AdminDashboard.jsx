import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../../components/common/Card';
import PageContainer from '../../components/common/PageContainer';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import { ShieldCheck, LogOut, X, Plus, Trash2, Edit2, Users, Layers, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../api/axios';

const AdminDashboard = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('HIERARCHY');
    const [selectedYear, setSelectedYear] = useState('');

    // Hierarchy State
    const [structures, setStructures] = useState([]);
    const [isStructureModalOpen, setIsStructureModalOpen] = useState(false);
    const [editStructureId, setEditStructureId] = useState(null);
    const [year, setYear] = useState('');
    const [branch, setBranch] = useState('');
    const [section, setSection] = useState('');

    // Users State
    const [users, setUsers] = useState([]);
    const [userRoleFilter, setUserRoleFilter] = useState('STUDENT');
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [editUserId, setEditUserId] = useState(null);
    const [uName, setUName] = useState('');
    const [uEmail, setUEmail] = useState('');
    const [uPassword, setUPassword] = useState('');
    const [uRole, setURole] = useState('STUDENT');
    const [uContextId, setUContextId] = useState('');

    // Delete Confirmation State
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, type: null, id: null, title: '', text: '' });

    // Section-wise Students State
    const [viewStudentsModal, setViewStudentsModal] = useState({ isOpen: false, structure: null });

    useEffect(() => {
        if (activeTab === 'HIERARCHY') fetchStructures();
        if (activeTab === 'USERS') fetchUsers();
    }, [activeTab, userRoleFilter]);

    useEffect(() => {
        if (structures.length > 0) {
            const years = [...new Set(structures.map(s => String(s.year)))].sort();
            if (!years.includes(selectedYear)) {
                setSelectedYear(years[0]);
            }
        }
    }, [structures, selectedYear]);

    const uniqueYears = [...new Set(structures.map(s => String(s.year)))].sort();
    const structuresForYear = structures.filter(s => String(s.year) === selectedYear);
    const uniqueBranches = [...new Set(structuresForYear.map(s => s.branch))].sort();

    // ==========================================
    // Hierarchy Logic
    // ==========================================
    const fetchStructures = async () => {
        try {
            const res = await api.get('/api/admin/academic');
            if (Array.isArray(res.data)) setStructures(res.data);
        } catch (error) { console.error('Error fetching structures:', error); }
    };

    const handleSaveStructure = async (e) => {
        e.preventDefault();
        const url = editStructureId ? `/api/admin/academic/${editStructureId}` : '/api/admin/academic';
        const method = editStructureId ? 'PUT' : 'POST';

        try {
            const res = await api({
                url,
                method,
                data: { year, branch, section }
            });
            if (res.data) {
                fetchStructures();
                closeStructureModal();
            } else {
                alert('Failed to save structure');
            }
        } catch (error) { console.error('Submission error:', error); }
    };

    const handleDeleteStructure = (id) => {
        setDeleteModal({
            isOpen: true,
            type: 'STRUCTURE',
            id,
            title: 'Delete Branch Node?',
            text: 'This will irreversibly shred the node and instantly unassign all enrolled students to mitigate data corruption. Proceed?'
        });
    };

    const confirmDeleteStructure = async (id) => {
        setStructures(prev => prev.filter(s => s._id !== id));
        try {
            await api.delete(`/api/admin/academic/${id}`);
        } catch (error) {
            console.error(error);
            fetchStructures();
        }
    };

    const openStructureModal = (structure = null, isPartial = false) => {
        if (structure && !isPartial) {
            setEditStructureId(structure._id);
            setYear(structure.year);
            setBranch(structure.branch);
            setSection(structure.section);
        } else if (structure && isPartial) {
            setEditStructureId(null);
            setYear(structure.year || '');
            setBranch(structure.branch || '');
            setSection(structure.section || '');
        } else {
            setEditStructureId(null);
            setYear('');
            setBranch('');
            setSection('');
        }
        setIsStructureModalOpen(true);
    };

    const closeStructureModal = () => setIsStructureModalOpen(false);

    // ==========================================
    // Users Logic
    // ==========================================
    const fetchUsers = async () => {
        try {
            const res = await api.get(`/api/admin/users?role=${userRoleFilter}`);
            if (Array.isArray(res.data)) setUsers(res.data);

            // Need structures for the user edit dropdown
            if (structures.length === 0) fetchStructures();
        } catch (error) { console.error('Error fetching users:', error); }
    };

    const handleSaveUser = async (e) => {
        e.preventDefault();
        try {
            const reqBody = { name: uName, email: uEmail, role: uRole };
            if (uRole === 'STUDENT' && uContextId !== '') reqBody.academicContextId = uContextId;
            else if (uRole !== 'STUDENT') reqBody.academicContextId = null;

            if (!editUserId && uPassword) reqBody.password = uPassword;

            const url = editUserId ? `/api/admin/users/${editUserId}` : '/api/admin/users';
            const method = editUserId ? 'PUT' : 'POST';

            const res = await api({
                url,
                method,
                data: reqBody
            });

            if (res.data) {
                fetchUsers();
                fetchStructures(); // Update structure counts
                setIsUserModalOpen(false);
            } else {
                alert('Failed to save user');
            }
        } catch (error) { console.error(error) }
    };

    const handleDeleteUser = (id) => {
        setDeleteModal({
            isOpen: true,
            type: 'USER',
            id,
            title: 'Delete User Profile?',
            text: 'This action cannot be undone. System records mapped to this user will be entirely purged.'
        });
    };

    const confirmDeleteUser = async (id) => {
        setUsers(prev => prev.filter(u => u._id !== id));
        try {
            await api.delete(`/api/admin/users/${id}`);
            fetchStructures();
        } catch (error) {
            console.error(error);
            fetchUsers();
        }
    };

    const openUserModal = (user = null) => {
        if (user) {
            setEditUserId(user._id);
            setUName(user.name);
            setUEmail(user.email);
            setUPassword('');
            setURole(user.role);
            setUContextId(user.academicContext ? user.academicContext._id : '');
        } else {
            setEditUserId(null);
            setUName('');
            setUEmail('');
            setUPassword('');
            setURole(userRoleFilter !== 'ADMIN' ? userRoleFilter : 'STUDENT');
            setUContextId('');
        }
        setIsUserModalOpen(true);
    };

    const handleEditStudentFromModal = (student, structure) => {
        setViewStudentsModal({ isOpen: false, structure: null });
        openUserModal({
            ...student,
            role: 'STUDENT',
            academicContext: structure
        });
    };

    const handleDeleteStudentFromModal = (studentId) => {
        setViewStudentsModal({ isOpen: false, structure: null });
        handleDeleteUser(studentId);
    };

    // ==========================================
    // Delete Confirmation Logic
    // ==========================================
    const executeDelete = () => {
        if (deleteModal.type === 'STRUCTURE') confirmDeleteStructure(deleteModal.id);
        if (deleteModal.type === 'USER') confirmDeleteUser(deleteModal.id);
        setDeleteModal({ isOpen: false, type: null, id: null, title: '', text: '' });
    };

    // ==========================================
    // Render Functions
    // ==========================================
    return (
        <PageContainer>
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-8">
                <div>
                    <h1 className="text-3xl font-heading font-bold tracking-tight text-text-primary mb-2 flex items-center gap-3">
                        <ShieldCheck className="w-8 h-8 text-warning" />
                        System Administration
                    </h1>
                    <p className="text-text-secondary">Manage academic hierarchy and holistic system data</p>
                </div>
                <Button variant="danger" onClick={() => { localStorage.removeItem('token'); localStorage.removeItem('user'); navigate('/login'); }} className="flex items-center gap-2 text-sm">
                    <LogOut className="w-4 h-4" />
                    Logout
                </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8">
                <Card className="col-span-1 lg:col-span-1 p-4 shadow-level1 h-fit">
                    <div className="flex flex-col gap-2">
                        <button
                            onClick={() => setActiveTab('HIERARCHY')}
                            className={`flex items-center gap-3 w-full p-3 rounded-[var(--radius-md)] transition-all ${activeTab === 'HIERARCHY' ? 'bg-primary-light/10 text-primary border border-primary/20' : 'text-text-secondary hover:bg-surface-alt hover:text-text-primary'}`}
                        >
                            <Layers className="w-5 h-5" />
                            <span className="font-semibold text-sm">Academic Hierarchy</span>
                        </button>
                        <button
                            onClick={() => setActiveTab('USERS')}
                            className={`flex items-center gap-3 w-full p-3 rounded-[var(--radius-md)] transition-all ${activeTab === 'USERS' ? 'bg-primary-light/10 text-primary border border-primary/20' : 'text-text-secondary hover:bg-surface-alt hover:text-text-primary'}`}
                        >
                            <Users className="w-5 h-5" />
                            <span className="font-semibold text-sm">User Directory</span>
                        </button>
                    </div>
                </Card>

                <div className="col-span-1 lg:col-span-3">
                    {activeTab === 'HIERARCHY' && (
                        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}>
                            <Card className="w-full p-0 overflow-hidden shadow-level1">
                                <div className="p-6 border-b border-border-base bg-surface-base">
                                    <h3 className="text-xl font-heading font-bold text-text-primary">Hierarchy Configurations</h3>
                                </div>

                                <div className="p-6">
                                    {structures.length === 0 ? (
                                        <div className="py-12 border-2 border-dashed border-border-base rounded-2xl text-center flex flex-col items-center justify-center bg-surface-alt/30">
                                            <Layers className="w-12 h-12 text-text-muted mb-4 opacity-50" />
                                            <h4 className="text-lg font-bold text-text-primary mb-2">No Academic Structures Found</h4>
                                            <p className="text-text-secondary text-sm max-w-sm mb-6">Start by building your academic hierarchy. Add years, branches, and sections to organize your institution.</p>
                                            <Button variant="primary" onClick={() => openStructureModal()}>Create First Node</Button>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col gap-6 lg:gap-8 items-start w-full">
                                            {/* Year Navigation Horizontal Tabs & Add Node */}
                                            <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                                                <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar bg-surface-alt/50 rounded-xl border border-border-base p-1.5 flex-wrap sm:flex-nowrap">
                                                    {uniqueYears.map(y => (
                                                        <button
                                                            key={y}
                                                            onClick={() => setSelectedYear(y)}
                                                            className={`px-6 py-2 rounded-lg font-bold transition-all whitespace-nowrap flex-shrink-0 flex items-center justify-center ${selectedYear === y
                                                                    ? 'bg-primary text-white shadow-sm'
                                                                    : 'bg-transparent text-text-secondary hover:bg-surface border border-transparent hover:border-border-base'
                                                                }`}
                                                        >
                                                            <span className="text-sm">{y}{y === "1" ? "st" : y === "2" ? "nd" : y === "3" ? "rd" : "th"} yr</span>
                                                        </button>
                                                    ))}
                                                </div>
                                                <Button variant="primary" onClick={() => openStructureModal({ year: selectedYear }, true)} className="flex items-center justify-center gap-2 text-sm shrink-0 h-full py-2.5">
                                                    <Plus className="w-4 h-4" /> Add Node
                                                </Button>
                                            </div>

                                            {/* Branches Area */}
                                            <div className="w-full overflow-x-auto pb-6 -mx-2 px-2 hide-scrollbar">
                                                <div className="flex gap-6 items-stretch min-h-[400px]">
                                                    {uniqueBranches.map(branchName => {
                                                        const sections = structuresForYear.filter(s => s.branch === branchName).sort((a, b) => a.section.localeCompare(b.section));
                                                        return (
                                                            <div key={branchName} className="min-w-[320px] max-w-[360px] flex flex-col rounded-2xl bg-surface border border-border-base shadow-lg overflow-hidden flex-shrink-0 h-full">
                                                                {/* Branch Header */}
                                                                <div className="p-5 bg-gradient-to-br from-surface-alt to-surface border-b border-border-base relative overflow-hidden group">
                                                                    <div className="absolute top-0 left-0 w-full h-1 bg-primary transform origin-left transition-transform group-hover:scale-x-100" />
                                                                    <h4 className="text-xl font-heading font-bold text-text-primary tracking-tight">{branchName}</h4>
                                                                    <p className="text-sm text-text-secondary mt-1">{sections.length} Section{sections.length !== 1 ? 's' : ''}</p>
                                                                </div>

                                                                {/* Sections List */}
                                                                <div className="flex-1 p-5 overflow-y-auto flex flex-col gap-3 custom-scrollbar bg-surface/50">
                                                                    {sections.map(sec => (
                                                                        <div key={sec._id} className="flex flex-col p-4 rounded-xl bg-surface border border-border-subtle hover:border-primary/40 hover:shadow-md transition-all group relative overflow-hidden">
                                                                            <div className="flex items-start justify-between mb-2 relative z-10">
                                                                                <div className="flex items-center gap-2">
                                                                                    <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                                                                                        {sec.section}
                                                                                    </div>
                                                                                    <div>
                                                                                        <h5 className="font-bold text-text-primary">Section {sec.section}</h5>
                                                                                    </div>
                                                                                </div>
                                                                                <Badge color={sec.students?.length > 0 ? "success" : "warning"} className="text-[10px] px-2 py-0.5">
                                                                                    {sec.students?.length || 0} Students
                                                                                </Badge>
                                                                            </div>

                                                                            <div className="flex items-center justify-end gap-1 mt-2 pt-3 border-t border-border-subtle relative z-10">
                                                                                <button onClick={() => setViewStudentsModal({ isOpen: true, structure: sec })} className="p-2 text-text-secondary hover:text-primary hover:bg-primary/10 rounded-lg transition-colors flex flex-1 items-center justify-center gap-1.5 group/btn" title="View Students">
                                                                                    <Users className="w-4 h-4" /> <span className="text-xs font-medium opacity-0 group-hover/btn:opacity-100 hidden sm:block transition-opacity">Students</span>
                                                                                </button>
                                                                                <div className="w-px h-4 bg-border-base" />
                                                                                <button onClick={() => openStructureModal(sec, false)} className="p-2 text-text-secondary hover:text-primary hover:bg-primary/10 rounded-lg transition-colors flex flex-1 items-center justify-center gap-1.5 group/btn" title="Edit">
                                                                                    <Edit2 className="w-4 h-4" /> <span className="text-xs font-medium opacity-0 group-hover/btn:opacity-100 hidden sm:block transition-opacity">Edit</span>
                                                                                </button>
                                                                                <div className="w-px h-4 bg-border-base" />
                                                                                <button onClick={() => handleDeleteStructure(sec._id)} className="p-2 text-text-secondary hover:text-danger hover:bg-danger/10 rounded-lg transition-colors flex flex-1 items-center justify-center gap-1.5 group/btn" title="Delete">
                                                                                    <Trash2 className="w-4 h-4" /> <span className="text-xs font-medium opacity-0 group-hover/btn:opacity-100 hidden sm:block transition-opacity">Delete</span>
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>

                                                                {/* Add Section Action */}
                                                                <div className="p-4 border-t border-border-base bg-surface-alt/30">
                                                                    <button onClick={() => openStructureModal({ year: selectedYear, branch: branchName }, true)} className="w-full py-3 rounded-lg border-2 border-dashed border-border-base hover:border-primary text-text-secondary hover:text-primary transition-colors flex items-center justify-center gap-2 font-medium bg-surface hover:bg-primary/5">
                                                                        <Plus className="w-4 h-4" /> Add Section
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </Card>
                        </motion.div>
                    )}

                    {activeTab === 'USERS' && (
                        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}>
                            <Card className="w-full p-0 overflow-hidden shadow-level1">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-6 border-b border-border-base bg-surface-base">
                                    <h3 className="text-xl font-heading font-bold text-text-primary">System Users</h3>
                                    <div className="flex items-center gap-4 w-full sm:w-auto">
                                        <div className="flex gap-1 p-1 bg-surface-alt rounded-lg border border-border-base flex-1 sm:flex-none">
                                            {['STUDENT', 'TEACHER'].map((r) => (
                                                <button
                                                    key={r}
                                                    onClick={() => setUserRoleFilter(r)}
                                                    className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] transition-all ${userRoleFilter === r ? 'bg-primary text-white shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-white/50 dark:hover:bg-white/5'}`}
                                                >
                                                    {r === 'TEACHER' ? 'FACULTY' : r}
                                                </button>
                                            ))}
                                        </div>
                                        <Button variant="primary" onClick={() => openUserModal()} className="flex items-center gap-2 text-sm shrink-0">
                                            <Plus className="w-4 h-4" /> Add User
                                        </Button>
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left whitespace-nowrap text-sm">
                                        <thead className="bg-surface-alt border-b border-border-base">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold text-text-secondary uppercase text-xs tracking-wider">Name & Email</th>
                                                <th className="px-6 py-4 font-semibold text-text-secondary uppercase text-xs tracking-wider">Role</th>
                                                {userRoleFilter === 'STUDENT' && <th className="px-6 py-4 font-semibold text-text-secondary uppercase text-xs tracking-wider">Class Context</th>}
                                                <th className="px-6 py-4 font-semibold text-text-secondary uppercase text-xs tracking-wider text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border-subtle bg-surface">
                                            {users.length === 0 ? (
                                                <tr>
                                                    <td colSpan={userRoleFilter === 'STUDENT' ? "4" : "3"} className="px-6 py-8 text-center text-text-secondary italic">
                                                        No {userRoleFilter.toLowerCase()}s found.
                                                    </td>
                                                </tr>
                                            ) : users.map((user) => (
                                                <tr key={user._id} className="hover:bg-surface-alt/50 transition-colors group">
                                                    <td className="px-6 py-4">
                                                        <div className="font-medium text-text-primary">{user.name}</div>
                                                        <div className="text-xs text-text-secondary mt-0.5">{user.email}</div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <Badge color={user.role === 'ADMIN' ? 'danger' : user.role === 'TEACHER' ? 'primary' : 'success'}>
                                                            {user.role === 'TEACHER' ? 'FACULTY' : user.role}
                                                        </Badge>
                                                    </td>
                                                    {userRoleFilter === 'STUDENT' && (
                                                        <td className="px-6 py-4 text-sm text-text-secondary">
                                                            {user.academicContext ? `Y${user.academicContext.year} • ${user.academicContext.branch} • Sec ${user.academicContext.section}` : <span className="text-warning italic text-xs">Unassigned</span>}
                                                        </td>
                                                    )}
                                                    <td className="px-6 py-4 text-right flex items-center justify-end gap-2 h-full py-auto">
                                                        <button onClick={() => openUserModal(user)} className="text-text-muted hover:text-primary hover:bg-primary-light/10 transition-colors p-1.5 rounded-md mt-2">
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => handleDeleteUser(user._id)} className="text-text-muted hover:text-danger hover:bg-danger/10 transition-colors p-1.5 rounded-md mt-2">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </Card>
                        </motion.div>
                    )}
                </div>
            </div>

            {/* Structure Modal */}
            <AnimatePresence>
                {isStructureModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background-base/80 backdrop-blur-sm">
                        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-md">
                            <Card className="p-6 border-primary/30 shadow-level3">
                                <div className="flex justify-between items-center mb-6">
                                    <h3 className="text-xl font-bold font-heading text-text-primary flex items-center gap-2">
                                        <Layers className="w-5 h-5 text-primary" />
                                        {editStructureId ? 'Edit' : 'Add'} Academic Node
                                    </h3>
                                    <button onClick={closeStructureModal} className="text-text-muted hover:text-text-primary transition-colors"><X className="w-5 h-5" /></button>
                                </div>
                                <form onSubmit={handleSaveStructure} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-secondary mb-1.5">Year</label>
                                        <input type="text" placeholder="e.g. 2" required value={year} onChange={e => setYear(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-secondary mb-1.5">Branch Name</label>
                                        <input type="text" placeholder="e.g. Computer Science" required value={branch} onChange={e => setBranch(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-secondary mb-1.5">Section</label>
                                        <input type="text" placeholder="e.g. A" required value={section} onChange={e => setSection(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" />
                                    </div>
                                    <div className="pt-2">
                                        <Button type="submit" variant="primary" className="w-full justify-center">Save Configuration</Button>
                                    </div>
                                </form>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* User Edit Modal */}
            <AnimatePresence>
                {isUserModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background-base/80 backdrop-blur-sm">
                        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-md">
                            <Card className="p-6 border-primary/30 shadow-level3">
                                <div className="flex justify-between items-center mb-6">
                                    <h3 className="text-xl font-bold font-heading text-text-primary flex items-center gap-2">
                                        <Users className="w-5 h-5 text-primary" />
                                        {editUserId ? 'Edit' : 'Create'} User Profile
                                    </h3>
                                    <button onClick={() => setIsUserModalOpen(false)} className="text-text-muted hover:text-text-primary transition-colors"><X className="w-5 h-5" /></button>
                                </div>
                                <form onSubmit={handleSaveUser} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-secondary mb-1.5">Full Name</label>
                                        <input type="text" required value={uName} onChange={e => setUName(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-secondary mb-1.5">Email</label>
                                        <input type="email" required value={uEmail} onChange={e => setUEmail(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" />
                                    </div>
                                    {!editUserId && (
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1.5">Set Initial Password</label>
                                            <input type="text" required value={uPassword} onChange={e => setUPassword(e.target.value)} placeholder="Minimum 6 characters" className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" />
                                        </div>
                                    )}
                                    <div>
                                        <label className="block text-sm font-medium text-text-secondary mb-1.5">Role</label>
                                        <div className="relative">
                                            <select value={uRole} onChange={e => setURole(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all appearance-none cursor-pointer">
                                                <option value="STUDENT">Student</option>
                                                <option value="TEACHER">Faculty</option>
                                            </select>
                                            <div className="absolute right-4 top-3 pointer-events-none text-text-secondary">▼</div>
                                        </div>
                                    </div>

                                    {uRole === 'STUDENT' && (
                                        <div>
                                            <label className="block text-sm font-medium text-text-secondary mb-1.5">Academic Context</label>
                                            <div className="relative">
                                                <select value={uContextId} onChange={e => setUContextId(e.target.value)} className="w-full bg-surface-alt border border-border-base rounded-[var(--radius-md)] px-4 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all appearance-none cursor-pointer text-sm">
                                                    <option value="">Unassigned</option>
                                                    {structures.map(s => (
                                                        <option key={s._id} value={s._id}>Year {s.year} - {s.branch} - Sec {s.section}</option>
                                                    ))}
                                                </select>
                                                <div className="absolute right-4 top-3 pointer-events-none text-text-secondary text-xs">▼</div>
                                            </div>
                                        </div>
                                    )}
                                    <div className="pt-2">
                                        <Button type="submit" variant="primary" className="w-full justify-center">{editUserId ? 'Update Details' : 'Create User'}</Button>
                                    </div>
                                </form>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Delete Confirmation Modal */}
            <AnimatePresence>
                {deleteModal.isOpen && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-background-base/80 backdrop-blur-sm">
                        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-sm">
                            <Card className="p-6 text-center border-danger/20 shadow-level3">
                                <div className="w-16 h-16 rounded-full bg-danger/10 flex items-center justify-center mx-auto mb-4 border border-danger/20">
                                    <Trash2 className="w-8 h-8 text-danger" />
                                </div>
                                <h3 className="text-xl font-heading font-bold text-text-primary mb-2">{deleteModal.title}</h3>
                                <p className="text-text-secondary text-sm mb-6">{deleteModal.text}</p>
                                <div className="flex gap-3">
                                    <Button variant="ghost" onClick={() => setDeleteModal({ ...deleteModal, isOpen: false })} className="flex-1 justify-center bg-surface-alt hover:bg-border-subtle border border-border-base transition-colors">Cancel</Button>
                                    <Button variant="danger" onClick={executeDelete} className="flex-1 justify-center text-white shadow-lg transition-colors">Delete</Button>
                                </div>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* View Section-wise Students Modal */}
            <AnimatePresence>
                {viewStudentsModal.isOpen && viewStudentsModal.structure && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-background-base/80 backdrop-blur-sm">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0" onClick={() => setViewStudentsModal({ isOpen: false, structure: null })} />
                        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-2xl">
                            <Card className="p-6 max-h-[80vh] flex flex-col shadow-level3 border-primary/20">
                                <div className="flex justify-between items-center mb-6">
                                    <div>
                                        <h3 className="text-xl font-heading font-bold text-text-primary flex items-center gap-2">
                                            <Users className="w-5 h-5 text-primary" />
                                            Enrolled Students
                                        </h3>
                                        <p className="text-sm text-text-secondary mt-1">
                                            Year {viewStudentsModal.structure.year} • {viewStudentsModal.structure.branch} • Sec {viewStudentsModal.structure.section}
                                        </p>
                                    </div>
                                    <button onClick={() => setViewStudentsModal({ isOpen: false, structure: null })} className="text-text-muted hover:text-text-primary transition-colors"><X className="w-5 h-5" /></button>
                                </div>

                                <div className="overflow-y-auto pr-2 custom-scrollbar flex-1 min-h-0">
                                    {viewStudentsModal.structure.students && viewStudentsModal.structure.students.length > 0 ? (
                                        <div className="space-y-3">
                                            {viewStudentsModal.structure.students.map(student => (
                                                <div key={student._id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-[var(--radius-md)] bg-surface-alt border border-border-base hover:border-primary/30 transition-colors gap-3">
                                                    <div>
                                                        <div className="font-semibold text-text-primary">{student.name}</div>
                                                        <div className="text-xs text-text-secondary mt-0.5">{student.email}</div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <Badge color="primary" className="hidden sm:inline-flex font-mono text-[10px] tracking-wide">
                                                            ID: {student.rollNumber || 'PENDING'}
                                                        </Badge>
                                                        <button onClick={() => handleEditStudentFromModal(student, viewStudentsModal.structure)} className="text-text-muted hover:text-primary hover:bg-primary-light/10 transition-colors p-1.5 rounded-md cursor-pointer">
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => handleDeleteStudentFromModal(student._id)} className="text-text-muted hover:text-danger hover:bg-danger/10 transition-colors p-1.5 rounded-md cursor-pointer">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="py-12 text-center text-text-secondary border border-dashed border-border-base rounded-[var(--radius-md)] bg-surface-base">
                                            <Users className="w-10 h-10 mx-auto mb-3 opacity-30 text-text-muted" />
                                            <p className="text-sm font-medium text-text-muted">No students enrolled in this section yet.</p>
                                        </div>
                                    )}
                                </div>
                            </Card>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </PageContainer>
    );
};

export default AdminDashboard;
