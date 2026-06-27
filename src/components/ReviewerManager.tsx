import { useState } from 'react';
import { Reviewer } from '../types';
import { Plus, Trash2, User, Edit2, Check, X } from 'lucide-react';

interface Props {
  reviewers: Reviewer[];
  onAddReviewer: (reviewer: Reviewer) => void;
  onDeleteReviewer: (id: string) => void;
  onUpdateReviewer: (reviewer: Reviewer) => void;
}

const COLORS = [
  '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6',
  '#ec4899', '#14b8a6', '#f97316', '#06b6d4', '#6366f1'
];

export default function ReviewerManager({ reviewers, onAddReviewer, onDeleteReviewer, onUpdateReviewer }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onAddReviewer({
        id: crypto.randomUUID(),
        name,
        color: selectedColor,
      });
      setName('');
      setSelectedColor(COLORS[0]);
      setShowForm(false);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">Reviewers</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors"
        >
          <Plus size={20} />
          Add Reviewer
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-gray-50 p-6 rounded-lg mb-6">
          <div className="mb-4">
            <input
              type="text"
              placeholder="Reviewer Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              required
            />
          </div>

          <div className="mb-4">
            <label className="block text-sm font-semibold mb-2">Color</label>
            <div className="flex gap-2 flex-wrap">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  className={`w-10 h-10 rounded-full transition-transform ${
                    selectedColor === color ? 'ring-4 ring-gray-400 scale-110' : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="bg-purple-600 text-white px-6 py-2 rounded-lg hover:bg-purple-700"
            >
              Save Reviewer
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="bg-gray-300 text-gray-700 px-6 py-2 rounded-lg hover:bg-gray-400"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {reviewers.map((reviewer) => {
          const isEditing = editingId === reviewer.id;
          
          return (
            <div
              key={reviewer.id}
              className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-lg transition-shadow"
            >
              {isEditing ? (
                <div>
                  <div className="mb-3">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-purple-500"
                      placeholder="Name"
                    />
                  </div>
                  <div className="mb-3">
                    <div className="flex gap-1 flex-wrap">
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setEditColor(color)}
                          className={`w-8 h-8 rounded-full transition-transform ${
                            editColor === color ? 'ring-2 ring-gray-400 scale-110' : ''
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        if (editName.trim()) {
                          onUpdateReviewer({
                            ...reviewer,
                            name: editName,
                            color: editColor,
                          });
                          setEditingId(null);
                        }
                      }}
                      className="flex-1 bg-green-600 text-white px-2 py-1 rounded hover:bg-green-700 flex items-center justify-center gap-1"
                    >
                      <Check size={16} />
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="flex-1 bg-gray-300 text-gray-700 px-2 py-1 rounded hover:bg-gray-400 flex items-center justify-center gap-1"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center text-white"
                      style={{ backgroundColor: reviewer.color }}
                    >
                      <User size={24} />
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => {
                          setEditingId(reviewer.id);
                          setEditName(reviewer.name);
                          setEditColor(reviewer.color);
                        }}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={() => onDeleteReviewer(reviewer.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                  <h3 className="font-semibold text-gray-800">{reviewer.name}</h3>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
