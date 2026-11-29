import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { getCourseById, createCourse, updateCourse } from '../api/courses.api';
import { getErrorMessage } from '../utils/formatters';
import CourseForm from '../components/courses/CourseForm';
import Spinner from '../components/ui/Spinner';
import ErrorAlert from '../components/ui/ErrorAlert';

export default function CourseEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const [initialData, setInitialData] = useState(null);
  const [loading, setLoading] = useState(isEditMode);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isEditMode) return;
    let active = true;
    const loadCourse = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await getCourseById(id);
        if (active) {
          setInitialData(res.data || res);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    loadCourse();
    return () => {
      active = false;
    };
  }, [id, isEditMode]);

  const handleSubmit = async (formData) => {
    try {
      setError(null);
      if (isEditMode) {
        await updateCourse(id, formData);
        toast.success('Курс успешно обновлён');
        navigate(`/courses/${id}`);
      } else {
        const res = await createCourse(formData);
        const created = res.data || res;
        window.localStorage.removeItem('course_form_draft');
        toast.success('Курс успешно создан');
        navigate(created?.id ? `/courses/${created.id}` : '/');
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error(msg);
    }
  };

  if (loading) {
    return (
      <div className="py-16">
        <Spinner text="Загрузка данных курса..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div>
        <button
          type="button"
          onClick={() => navigate(isEditMode ? `/courses/${id}` : '/')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 border border-slate-800 text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-800 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Назад
        </button>
      </div>

      {error && <ErrorAlert message={error} />}

      {(!isEditMode || initialData) && (
        <CourseForm
          initialData={initialData}
          onSubmit={handleSubmit}
          onCancel={() => navigate(isEditMode ? `/courses/${id}` : '/')}
        />
      )}
    </div>
  );
}
