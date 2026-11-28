import { useEffect, useState, type FormEvent } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building,
  User,
  CheckCircle2,
  Upload,
  Plus,
  Send,
  FileText,
  Download,
  Edit,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { apiClient } from '@/lib/api/client';
import { LoadingSpinner } from '@/components/feedback/LoadingSpinner';
import { useAuth } from '@/lib/auth/AuthContext';

export function DesignDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();

  const [pkg, setPkg] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<{ status: number; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'versions' | 'drawings' | 'reviews' | 'client' | 'comments' | 'timeline'>('versions');

  // Modals & form state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPriority, setEditPriority] = useState('MEDIUM');
  const [editDesignerId, setEditDesignerId] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [designersList, setDesignersList] = useState<any[]>([]);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<any | null>(null);

  const [showVersionModal, setShowVersionModal] = useState(false);
  const [newVersionTitle, setNewVersionTitle] = useState('');
  const [newVersionChangelog, setNewVersionChangelog] = useState('');

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedVersionForUpload, setSelectedVersionForUpload] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileCategory, setFileCategory] = useState('DRAWING');
  const [fileDesc, setFileDesc] = useState('');

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewVersionId, setReviewVersionId] = useState('');
  const [reviewDecision, setReviewDecision] = useState<'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED'>('APPROVED');
  const [reviewComments, setReviewComments] = useState('');
  const [revisionReason, setRevisionReason] = useState('');

  const [showClientModal, setShowClientModal] = useState(false);
  const [clientVersionId, setClientVersionId] = useState('');
  const [clientStatus, setClientStatus] = useState<'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED' | 'PENDING'>('APPROVED');
  const [clientContactName, setClientContactName] = useState('');
  const [clientContactEmail, setClientContactEmail] = useState('');
  const [clientComments, setClientComments] = useState('');

  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [commentType, setCommentType] = useState('INTERNAL');

  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const canManageVersions = hasPermission('designs.manage_versions');
  const canSubmit = hasPermission('designs.submit');
  const canReview = hasPermission('designs.review');
  const canApproveInternal = hasPermission('designs.approve_internal');
  const canRecordClient = hasPermission('designs.client_approval.record');
  const canUpload = hasPermission('designs.upload');
  const canComment = hasPermission('designs.comments.create');
  const canUpdate = hasPermission('designs.update');
  const canDelete = hasPermission('designs.delete');

  const loadPackageDetails = async () => {
    try {
      setLoading(true);
      setPageError(null);
      const res = await apiClient.get<any>(`/designs/${id}`);
      setPkg(res.data);
      if (res.data) {
        setEditTitle(res.data.title || '');
        setEditDescription(res.data.description || '');
        setEditCategory(res.data.category || 'ARCHITECTURAL');
        setEditPriority(res.data.priority || 'MEDIUM');
        setEditDesignerId(res.data.assignedDesignerId || '');
        setEditDueDate(res.data.dueDate ? new Date(res.data.dueDate).toISOString().split('T')[0] : '');
      }
      if (res.data?.versions?.length > 0) {
        setSelectedVersionForUpload(res.data.versions[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load design package details', err);
      const status = err?.status || (err?.message?.includes('403') || err?.message?.includes('authorised') ? 403 : err?.message?.includes('404') ? 404 : 500);
      setPageError({
        status,
        message: err?.message || 'Failed to load design package.',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadDesigners = async () => {
    if (!canUpdate) return;
    try {
      const res = await apiClient.get<any[]>('/designs/meta/designers');
      setDesignersList(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      // Fallback silently without throwing unhandled error
      console.warn('Could not load designers list for edit modal', err);
    }
  };

  const loadComments = async () => {
    try {
      const res = await apiClient.get<any[]>(`/designs/comments/package/${id}`);
      setComments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load comments', err);
    }
  };

  useEffect(() => {
    void loadPackageDetails();
    void loadComments();
    void loadDesigners();
  }, [id]);

  // Edit Design Package Handler
  const handleEditPackage = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.patch(`/designs/${id}`, {
        title: editTitle,
        description: editDescription || undefined,
        category: editCategory,
        priority: editPriority,
        assignedDesignerId: editDesignerId || null,
        dueDate: editDueDate ? new Date(editDueDate).toISOString() : null,
      });
      setShowEditModal(false);
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update design package.');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Design Package Handler
  const handleDeletePackage = async () => {
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.delete(`/designs/${id}`);
      setShowDeleteModal(false);
      navigate('/designs');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to delete design package.');
      setSubmitting(false);
    }
  };

  // Delete Drawing / File Attachment Handler
  const handleDeleteFile = async () => {
    if (!fileToDelete) return;
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.delete(`/designs/files/${fileToDelete.id}`);
      setFileToDelete(null);
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to delete attachment.');
    } finally {
      setSubmitting(false);
    }
  };

  // Create Revision Version (V2, V3...)
  const handleCreateVersion = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.post('/designs/versions', {
        designPackageId: id,
        title: newVersionTitle,
        changelog: newVersionChangelog || undefined,
      });
      setShowVersionModal(false);
      setNewVersionTitle('');
      setNewVersionChangelog('');
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to create revision version.');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Version for Review
  const handleSubmitForReview = async (versionId: string) => {
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.post(`/designs/versions/${versionId}/submit`, {
        submissionNotes: 'Ready for internal review',
      });
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to submit version.');
    } finally {
      setSubmitting(false);
    }
  };

  // Internal Review (Approve / Request Revision)
  const handleInternalReview = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.post(`/designs/versions/${reviewVersionId}/review`, {
        decision: reviewDecision,
        comments: reviewComments || undefined,
        revisionReason: revisionReason || undefined,
      });
      setShowReviewModal(false);
      setReviewComments('');
      setRevisionReason('');
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to record review.');
    } finally {
      setSubmitting(false);
    }
  };

  // Record Client Approval
  const handleClientApproval = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setActionError(null);
      await apiClient.post(`/designs/versions/${clientVersionId}/client-approval`, {
        status: clientStatus,
        clientContactName,
        clientContactEmail: clientContactEmail || undefined,
        comments: clientComments || undefined,
      });
      setShowClientModal(false);
      setClientComments('');
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to record client approval.');
    } finally {
      setSubmitting(false);
    }
  };

  // Upload Drawing / File
  const handleUploadFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setActionError('Please select a file to upload.');
      return;
    }
    try {
      setSubmitting(true);
      setActionError(null);

      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('designVersionId', selectedVersionForUpload);
      formData.append('category', fileCategory);
      if (fileDesc) {
        formData.append('description', fileDesc);
      }

      await apiClient.post('/designs/files/upload', formData);
      setShowUploadModal(false);
      setSelectedFile(null);
      setFileDesc('');
      await loadPackageDetails();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to upload file.');
    } finally {
      setSubmitting(false);
    }
  };

  // Post Comment
  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    try {
      setSubmitting(true);
      await apiClient.post('/designs/comments', {
        designPackageId: id,
        content: newComment,
        commentType,
      });
      setNewComment('');
      await loadComments();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading design workspace..." />;

  if (pageError) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl">
          <div className="inline-flex p-3 bg-rose-100 text-rose-600 rounded-full mb-3">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-1">
            {pageError.status === 403
              ? 'Access Restricted'
              : pageError.status === 404
              ? 'Design Package Not Found'
              : 'Error Loading Design Workspace'}
          </h2>
          <p className="text-sm text-slate-600 mb-4">
            {pageError.status === 403
              ? 'You are not authorised to view this design package. Contact the project manager or organisation administrator if you require access.'
              : pageError.status === 404
              ? 'The requested design package does not exist or may have been deleted.'
              : pageError.message}
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              to="/designs"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Designs
            </Link>
            {pageError.status !== 403 && pageError.status !== 404 && (
              <button
                onClick={() => void loadPackageDetails()}
                className="px-4 py-2 border border-slate-300 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="py-12 text-center text-slate-500">
        <p>No design package found.</p>
        <Link to="/designs" className="mt-2 inline-block text-indigo-600 hover:underline text-sm font-medium">
          Back to Design Management
        </Link>
      </div>
    );
  }

  const currentVersion = pkg.versions?.find((v: any) => v.isCurrent) || pkg.versions?.[0];

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link
            to="/designs/list"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors uppercase tracking-wider mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Design Packages
          </Link>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
              {pkg.packageNumber}
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{pkg.title}</h1>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
            <span className="flex items-center gap-1">
              <Building className="h-3.5 w-3.5 text-slate-400" />
              {pkg.project?.name} ({pkg.project?.projectNumber})
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <User className="h-3.5 w-3.5 text-slate-400" />
              Designer: {pkg.assignedDesigner?.name || 'Unassigned'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canUpdate && (
            <button
              onClick={() => setShowEditModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-md hover:bg-slate-50 transition-colors shadow-sm"
              title="Edit Design Package details"
            >
              <Edit className="h-4 w-4 text-slate-500" />
              Edit
            </button>
          )}

          {canDelete && (
            <button
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-rose-200 text-rose-600 text-sm font-medium rounded-md hover:bg-rose-50 transition-colors shadow-sm"
              title="Delete Design Package"
            >
              <Trash2 className="h-4 w-4 text-rose-500" />
              Delete
            </button>
          )}

          {canUpload && currentVersion && currentVersion.internalReviewStatus !== 'APPROVED' && (
            <button
              onClick={() => {
                setSelectedVersionForUpload(currentVersion.id);
                setShowUploadModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-md hover:bg-slate-50 transition-colors"
            >
              <Upload className="h-4 w-4" />
              Attach Drawing
            </button>
          )}

          {canManageVersions && (
            <button
              onClick={() => setShowVersionModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-md shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Revision (Version)
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-500 font-bold">
            ×
          </button>
        </div>
      )}

      {/* Overview Metric Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">Category</span>
          <span className="text-sm font-semibold text-slate-900 mt-0.5 block">
            {pkg.category.replace(/_/g, ' ')}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">Current Version</span>
          <span className="text-sm font-semibold text-indigo-600 mt-0.5 block">
            {currentVersion ? `V${currentVersion.versionNumber} (${currentVersion.title})` : 'None'}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">Internal Review</span>
          <span className="text-sm font-semibold mt-0.5 block">
            {currentVersion?.internalReviewStatus || 'N/A'}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">Execution Status</span>
          <span className="text-sm font-semibold mt-0.5 block">
            {pkg.isExecutionReady ? (
              <span className="text-emerald-600 flex items-center gap-1 font-bold">
                <CheckCircle2 className="h-4 w-4" /> Ready for Execution
              </span>
            ) : (
              <span className="text-slate-500">Pending Approvals</span>
            )}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 flex gap-6 text-sm font-medium text-slate-600 overflow-x-auto whitespace-nowrap">
        <button
          onClick={() => setActiveTab('versions')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'versions'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent hover:text-slate-900'
          }`}
        >
          Versions ({pkg.versions?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('drawings')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'drawings'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent hover:text-slate-900'
          }`}
        >
          Drawing & File Library
        </button>
        <button
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'reviews'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent hover:text-slate-900'
          }`}
        >
          Internal Reviews
        </button>
        <button
          onClick={() => setActiveTab('client')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'client'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent hover:text-slate-900'
          }`}
        >
          Client Sign-off
        </button>
        <button
          onClick={() => setActiveTab('comments')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'comments'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent hover:text-slate-900'
          }`}
        >
          Collaboration ({comments.length})
        </button>
        <button
          onClick={() => setActiveTab('timeline')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'timeline'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent hover:text-slate-900'
          }`}
        >
          Activity Timeline
        </button>
      </div>

      {/* Tab 1: Versions */}
      {activeTab === 'versions' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
              Immutable Version History
            </h3>
            <span className="text-xs text-slate-500">
              Each revision is sealed and preserves review records.
            </span>
          </div>

          <div className="space-y-3">
            {pkg.versions?.map((ver: any) => (
              <div
                key={ver.id}
                className={`p-4 rounded-xl border bg-white shadow-sm transition-all ${
                  ver.isCurrent ? 'border-indigo-300 ring-1 ring-indigo-500/20' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-slate-900">
                        Version {ver.versionNumber}: {ver.title}
                      </span>
                      {ver.isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Current Revision
                        </span>
                      )}
                    </div>
                    {ver.changelog && (
                      <p className="text-xs text-slate-600 mt-1">{ver.changelog}</p>
                    )}
                    <div className="flex items-center gap-4 text-xs text-slate-400 mt-2">
                      <span>Created {new Date(ver.createdAt).toLocaleDateString()}</span>
                      <span>Internal: <strong>{ver.internalReviewStatus}</strong></span>
                      <span>Client: <strong>{ver.clientApprovalStatus}</strong></span>
                      <span>{ver.attachments?.length || 0} drawing(s)</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Submit for review */}
                    {canSubmit && ver.internalReviewStatus === 'DRAFT' && (
                      <button
                        onClick={() => handleSubmitForReview(ver.id)}
                        disabled={submitting}
                        className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition-colors"
                      >
                        Submit for Review
                      </button>
                    )}

                    {/* Conduct Review (PM / Owner) */}
                    {canReview &&
                      (ver.internalReviewStatus === 'SUBMITTED' ||
                        ver.internalReviewStatus === 'UNDER_REVIEW') && (
                        <button
                          onClick={() => {
                            setReviewVersionId(ver.id);
                            setReviewDecision('APPROVED');
                            setReviewComments('');
                            setRevisionReason('');
                            setShowReviewModal(true);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold rounded bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
                        >
                          Review & Decide
                        </button>
                      )}

                    {/* Record Client Approval */}
                    {canRecordClient && ver.internalReviewStatus === 'APPROVED' && (
                      <button
                        onClick={() => {
                          setClientVersionId(ver.id);
                          setClientContactName(pkg.project?.customer?.name || '');
                          setClientContactEmail(pkg.project?.customer?.email || '');
                          setShowClientModal(true);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
                      >
                        Record Client Sign-off
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Drawings */}
      {activeTab === 'drawings' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
              Drawings & Files ({pkg.versions?.flatMap((v: any) => v.attachments || []).length})
            </h3>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Uploaded By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pkg.versions?.flatMap((v: any) =>
                  (v.attachments || []).map((att: any) => (
                    <tr key={att.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-indigo-500" />
                          <span>{att.fileName}</span>
                        </div>
                        {att.description && (
                          <div className="text-xs text-slate-400 pl-6">{att.description}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                        V{v.versionNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">
                          {att.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {(att.fileSize / 1024).toFixed(1)} KB
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {att.uploadedBy?.name || 'User'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <a
                            href={att.fileUrl.startsWith('http') ? att.fileUrl : `http://localhost:5055${att.fileUrl}`}
                            target="_blank"
                            rel="noreferrer"
                            download
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                          >
                            <Download className="h-3.5 w-3.5" /> View / Download
                          </a>
                          {canUpload && (
                            <button
                              onClick={() => setFileToDelete(att)}
                              className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                              title="Delete Drawing / File"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Reviews */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
            Internal Review Audit Log
          </h3>
          <div className="space-y-3">
            {pkg.versions?.flatMap((v: any) => v.reviews || []).length === 0 ? (
              <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
                No formal review decisions recorded yet.
              </div>
            ) : (
              pkg.versions?.flatMap((v: any) =>
                (v.reviews || []).map((rev: any) => (
                  <div key={rev.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {rev.reviewer?.name || 'Reviewer'} ({rev.roleAtReview})
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded font-bold ${
                          rev.decision === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rev.decision === 'REVISION_REQUESTED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {rev.decision}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {new Date(rev.decidedAt).toLocaleString()}
                      </span>
                    </div>
                    {rev.revisionReason && (
                      <div className="text-xs font-medium text-rose-700 bg-rose-50 p-2 rounded border border-rose-100">
                        Revision Reason: {rev.revisionReason}
                      </div>
                    )}
                    {rev.comments && (
                      <p className="text-xs text-slate-600">{rev.comments}</p>
                    )}
                  </div>
                )),
              )
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Client Sign-off */}
      {activeTab === 'client' && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
            Client Approval Tracking
          </h3>
          <div className="space-y-3">
            {pkg.versions?.flatMap((v: any) => v.clientApprovals || []).length === 0 ? (
              <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
                No client sign-off records registered yet.
              </div>
            ) : (
              pkg.versions?.flatMap((v: any) =>
                (v.clientApprovals || []).map((appr: any) => (
                  <div key={appr.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          Client: {appr.clientContactName}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded font-bold ${
                          appr.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {appr.status}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        Recorded on {new Date(appr.approvalDate).toLocaleDateString()}
                      </span>
                    </div>
                    {appr.comments && (
                      <p className="text-xs text-slate-600">{appr.comments}</p>
                    )}
                    <div className="text-[11px] text-slate-400">
                      Recorded by: {appr.recordedBy?.name || 'Admin'}
                    </div>
                  </div>
                )),
              )
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Comments */}
      {activeTab === 'comments' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
              Collaboration & Feedback
            </h3>

            {/* Comment Form */}
            {canComment && (
              <form onSubmit={handlePostComment} className="space-y-3">
                <div className="flex gap-2">
                  <select
                    value={commentType}
                    onChange={(e) => setCommentType(e.target.value)}
                    className="border border-slate-300 rounded-md px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="INTERNAL">Internal Note</option>
                    <option value="REVIEW_FEEDBACK">Review Feedback</option>
                    <option value="CLIENT_FEEDBACK">Client Feedback</option>
                    <option value="REVISION_NOTE">Revision Note</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Write a feedback note or comment..."
                    className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium self-end py-2"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}

            {/* Comments List */}
            <div className="divide-y divide-slate-100 pt-2">
              {comments.map((c) => (
                <div key={c.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">{c.author?.name || 'User'}</span>
                    <span className="text-slate-400">{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <span className="inline-block text-[10px] px-1.5 py-0.5 rounded font-mono bg-slate-100 text-slate-600">
                    {c.commentType}
                  </span>
                  <p className="text-xs text-slate-700 whitespace-pre-line mt-1">{c.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Timeline */}
      {activeTab === 'timeline' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
            Design Activity History
          </h3>
          <div className="space-y-4 divide-y divide-slate-100">
            {pkg.activities?.map((act: any) => (
              <div key={act.id} className="pt-3 flex items-start justify-between">
                <div>
                  <div className="text-sm font-medium text-slate-900">{act.description}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {act.actor?.name || 'System'} • {act.action}
                  </div>
                </div>
                <div className="text-xs text-slate-400 whitespace-nowrap">
                  {new Date(act.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: Create Version */}
      {showVersionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Create New Revision Version</h3>
            <p className="text-xs text-slate-500">
              Creating a revision produces an immutable new version and resets approval status to fresh state.
            </p>
            <form onSubmit={handleCreateVersion} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Revision Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. V2 Client Review Revisions"
                  value={newVersionTitle}
                  onChange={(e) => setNewVersionTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Changelog & Revisions Summary
                </label>
                <textarea
                  rows={3}
                  placeholder="Detailed notes on what was changed or added in this revision..."
                  value={newVersionChangelog}
                  onChange={(e) => setNewVersionChangelog(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVersionModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-semibold"
                >
                  {submitting ? 'Creating...' : 'Create Version'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Upload Drawing */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Upload Drawing or 3D Render</h3>
            <form onSubmit={handleUploadFile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Version *</label>
                <select
                  value={selectedVersionForUpload}
                  onChange={(e) => setSelectedVersionForUpload(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {pkg.versions?.map((v: any) => (
                    <option key={v.id} value={v.id}>
                      Version {v.versionNumber}: {v.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Real File Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select File *</label>
                <div className="border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-lg p-4 text-center bg-slate-50/50 transition-colors">
                  <input
                    type="file"
                    id="file-upload-input"
                    required
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setSelectedFile(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />
                  <label htmlFor="file-upload-input" className="cursor-pointer block space-y-1">
                    <Upload className="h-6 w-6 text-slate-400 mx-auto" />
                    {selectedFile ? (
                      <div className="text-xs font-semibold text-indigo-600 truncate max-w-xs mx-auto">
                        {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                      </div>
                    ) : (
                      <>
                        <div className="text-xs font-medium text-slate-700">
                          Click to browse file
                        </div>
                        <div className="text-[10px] text-slate-400">
                          PDF, DWG, DXF, PNG, JPG, ZIP (up to 50MB)
                        </div>
                      </>
                    )}
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                <select
                  value={fileCategory}
                  onChange={(e) => setFileCategory(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="DRAWING">2D Drawing (PDF/DWG)</option>
                  <option value="RENDER_3D">3D Render (JPG/PNG)</option>
                  <option value="SPECIFICATION">Technical Specification</option>
                  <option value="CLIENT_SIGN_OFF">Client Sign-off Document</option>
                  <option value="PRESENTATION">Presentation Document</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">File Description</label>
                <input
                  type="text"
                  placeholder="e.g. High resolution CAD export"
                  value={fileDesc}
                  onChange={(e) => setFileDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedFile}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Uploading...' : 'Upload File'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Review & Decide */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Conduct Internal Review</h3>
            <form onSubmit={handleInternalReview} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Review Decision *</label>
                <select
                  value={reviewDecision}
                  onChange={(e) => setReviewDecision(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {canApproveInternal && <option value="APPROVED">Approve Version</option>}
                  <option value="REVISION_REQUESTED">Request Modifications (Revision)</option>
                  <option value="REJECTED">Reject Version</option>
                </select>
              </div>
              {reviewDecision === 'REVISION_REQUESTED' && (
                <div>
                  <label className="block text-xs font-semibold text-rose-700 mb-1">
                    Revision Reason *
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Specify the technical corrections or drawing changes required..."
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    className="w-full border border-rose-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Feedback Comments</label>
                <textarea
                  rows={2}
                  placeholder="Optional review notes..."
                  value={reviewComments}
                  onChange={(e) => setReviewComments(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-semibold"
                >
                  {submitting ? 'Recording...' : 'Submit Decision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Record Client Sign-off */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Record Client Approval Status</h3>
            <p className="text-xs text-slate-500">
              Captures formal client confirmation, feedback or requested revisions.
            </p>
            <form onSubmit={handleClientApproval} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status *</label>
                <select
                  value={clientStatus}
                  onChange={(e) => setClientStatus(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="APPROVED">Client Approved (Execution Ready)</option>
                  <option value="REVISION_REQUESTED">Client Requested Modifications</option>
                  <option value="REJECTED">Client Rejected</option>
                  <option value="PENDING">Pending Client Review</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Contact Name *
                </label>
                <input
                  type="text"
                  required
                  value={clientContactName}
                  onChange={(e) => setClientContactName(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Email
                </label>
                <input
                  type="email"
                  value={clientContactEmail}
                  onChange={(e) => setClientContactEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Comments / Meeting Notes
                </label>
                <textarea
                  rows={2}
                  value={clientComments}
                  onChange={(e) => setClientComments(e.target.value)}
                  placeholder="Notes from presentation or verification meeting..."
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold"
                >
                  {submitting ? 'Recording...' : 'Record Sign-off'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Design Package Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                <Edit className="h-5 w-5 text-indigo-600" />
                Edit Design Package
              </h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleEditPackage} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Package Title *
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="ARCHITECTURAL">Architectural Design</option>
                    <option value="INTERIOR">Interior Design</option>
                    <option value="FLOOR_PLANS">Floor Plans</option>
                    <option value="ELECTRICAL">Electrical Layouts</option>
                    <option value="PLUMBING">Plumbing Layouts</option>
                    <option value="CEILING">Ceiling Plans</option>
                    <option value="ELEVATIONS">Elevations</option>
                    <option value="SECTIONS">Sections</option>
                    <option value="FURNITURE">Furniture Layouts</option>
                    <option value="MATERIAL_FINISH">Material & Finish</option>
                    <option value="VISUALISATIONS_3D">3D Visualisations</option>
                    <option value="CONSTRUCTION_DRAWINGS">Construction Drawings</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Priority *
                  </label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value)}
                    className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Designer
                </label>
                <select
                  value={editDesignerId}
                  onChange={(e) => setEditDesignerId(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Unassigned</option>
                  {designersList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Design Scope & Description
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-semibold"
                >
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="p-2 bg-rose-50 rounded-full">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900">Delete Design Package?</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to delete <strong className="text-slate-900">{pkg.packageNumber} — {pkg.title}</strong>? All versions, drawing files, comments, and review logs associated with this package will be permanently removed.
            </p>

            <div className="flex justify-end gap-2 mt-6 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeletePackage}
                disabled={submitting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-xs font-semibold"
              >
                {submitting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Drawing / File Confirmation Modal */}
      {fileToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="p-2 bg-rose-50 rounded-full">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900">Delete Drawing / File?</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to delete <strong className="text-slate-900">{fileToDelete.fileName}</strong>? The file attachment will be permanently removed from this version.
            </p>

            <div className="flex justify-end gap-2 mt-6 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setFileToDelete(null)}
                className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteFile}
                disabled={submitting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-xs font-semibold"
              >
                {submitting ? 'Deleting...' : 'Delete File'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
