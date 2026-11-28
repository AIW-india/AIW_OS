import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import { LoadingSpinner } from '@/components/feedback/LoadingSpinner';

const DESIGN_CATEGORIES = [
  { value: 'ARCHITECTURAL', label: 'Architectural Design' },
  { value: 'INTERIOR', label: 'Interior Design' },
  { value: 'FLOOR_PLANS', label: 'Floor Plans' },
  { value: 'ELECTRICAL', label: 'Electrical Layouts' },
  { value: 'PLUMBING', label: 'Plumbing Layouts' },
  { value: 'CEILING', label: 'Ceiling Plans' },
  { value: 'ELEVATIONS', label: 'Elevations' },
  { value: 'SECTIONS', label: 'Sections' },
  { value: 'FURNITURE', label: 'Furniture Layouts' },
  { value: 'MATERIAL_FINISH', label: 'Material & Finish Selections' },
  { value: 'VISUALISATIONS_3D', 'label': '3D Visualisations' },
  { value: 'CONSTRUCTION_DRAWINGS', label: 'Construction Drawings' },
];

export function CreateDesignPackagePage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<any[]>([]);
  const [designers, setDesigners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ARCHITECTURAL');
  const [priority, setPriority] = useState('MEDIUM');
  const [assignedDesignerId, setAssignedDesignerId] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [initialVersionTitle, setInitialVersionTitle] = useState('V1 Initial Draft');

  useEffect(() => {
    async function initData() {
      setLoading(true);
      setError(null);

      // 1. Load Projects independently
      try {
        const projRes = await apiClient.get<any[]>('/projects');
        setProjects(Array.isArray(projRes.data) ? projRes.data : []);
      } catch (err: any) {
        console.error('Failed to load projects', err);
        setError(err?.message || 'Failed to load projects. Ensure you have project access.');
      }

      // 2. Load Designers from dedicated endpoint (designs.view permitted)
      try {
        const designersRes = await apiClient.get<any[]>('/designs/meta/designers');
        setDesigners(Array.isArray(designersRes.data) ? designersRes.data : []);
      } catch (err: any) {
        // Fallback: non-blocking, designer assignment can still be unassigned
        console.warn('Could not load designers list:', err);
      } finally {
        setLoading(false);
      }
    }
    void initData();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Please select an active project.');
      return;
    }
    if (!title.trim()) {
      setError('Package title is required.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const payload: any = {
        projectId,
        title,
        category,
        priority,
        description: description || undefined,
        assignedDesignerId: assignedDesignerId || undefined,
        dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
        initialVersionTitle: initialVersionTitle || undefined,
      };

      const res = await apiClient.post<any>('/designs', payload);
      navigate(`/designs/${res.data.id}`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create design package.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Preparing form resources..." />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Top back button */}
      <div>
        <Link
          to="/designs/list"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Design Packages
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Create New Design Package</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Initialize an immutable design deliverable and version tracking workspace for an existing project.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Linked Project */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Linked Project *
            </label>
            <div className="relative">
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">-- Select Project --</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.projectNumber})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Package Deliverable Title *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Ground Floor Electrical Layouts & Conduits"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Category & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {DESIGN_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>

          {/* Designer & Due Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Assigned Architect / Designer
              </label>
              <select
                value={assignedDesignerId}
                onChange={(e) => setAssignedDesignerId(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">-- Unassigned (Assign Later) --</option>
                {designers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Deliverable Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Initial Version Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Initial Version 1 Name
            </label>
            <input
              type="text"
              value={initialVersionTitle}
              onChange={(e) => setInitialVersionTitle(e.target.value)}
              placeholder="e.g. V1 Initial Concept Submission"
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Technical Specifications & Requirements
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe requirements, codes, client preferences, or structural constraints..."
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <Link
              to="/designs/list"
              className="px-4 py-2 border border-slate-300 text-sm font-medium text-slate-700 rounded-md hover:bg-slate-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-md shadow-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Creating Package...' : 'Create Design Package'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
