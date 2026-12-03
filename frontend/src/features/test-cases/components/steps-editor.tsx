"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { TestStep } from "@spectrace/shared";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

interface SortableStepRowProps {
  step: TestStep;
  index: number;
  canRemove: boolean;
  actionPlaceholder: string;
  expectedPlaceholder: string;
  onChange: (index: number, field: "action" | "expectedResult", value: string) => void;
  onRemove: (index: number) => void;
}

function SortableStepRow({
  step,
  index,
  canRemove,
  actionPlaceholder,
  expectedPlaceholder,
  onChange,
  onRemove,
}: SortableStepRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: step.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-start gap-2 rounded-md border border-border-subtle bg-canvas p-2.5"
    >
      <button
        type="button"
        className="mt-1.5 cursor-grab text-muted hover:text-primary active:cursor-grabbing"
        aria-label={`Drag step ${index + 1}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <span className="mt-1.5 w-6 shrink-0 font-mono text-xs font-semibold text-accent">
        #{index + 1}
      </span>

      <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
        <Input
          value={step.action}
          onChange={(e) => onChange(index, "action", e.target.value)}
          placeholder={actionPlaceholder}
        />
        <Input
          value={step.expectedResult}
          onChange={(e) => onChange(index, "expectedResult", e.target.value)}
          placeholder={expectedPlaceholder}
        />
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={!canRemove}
        onClick={() => onRemove(index)}
        title="Remove step"
      >
        <Trash2 className="h-4 w-4 text-danger" />
      </Button>
    </div>
  );
}

interface StepsEditorProps {
  steps: TestStep[];
  onChange: (steps: TestStep[]) => void;
}

export function StepsEditor({ steps, onChange }: StepsEditorProps) {
  const t = useTranslations("testCases");
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reindex = (list: TestStep[]): TestStep[] =>
    list.map((s, idx) => ({ ...s, order: idx + 1 }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = steps.findIndex((s) => s.id === active.id);
    const newIndex = steps.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onChange(reindex(arrayMove(steps, oldIndex, newIndex)));
  };

  const handleFieldChange = (index: number, field: "action" | "expectedResult", value: string) => {
    const updated = steps.map((s, idx) => (idx === index ? { ...s, [field]: value } : s));
    onChange(updated);
  };

  const handleAdd = () => {
    onChange(
      reindex([
        ...steps,
        {
          id: crypto.randomUUID(),
          order: steps.length + 1,
          action: "",
          expectedResult: "",
        },
      ]),
    );
  };

  const handleRemove = (index: number) => {
    if (steps.length <= 1) return;
    onChange(reindex(steps.filter((_, idx) => idx !== index)));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-secondary">
          {t("stepsLabel")} ({steps.length})
        </span>
        <Button type="button" variant="outline" size="sm" onClick={handleAdd}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          {t("addStep")}
        </Button>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {steps.map((step, index) => (
              <SortableStepRow
                key={step.id}
                step={step}
                index={index}
                canRemove={steps.length > 1}
                actionPlaceholder={t("stepActionPlaceholder")}
                expectedPlaceholder={t("stepExpectedPlaceholder")}
                onChange={handleFieldChange}
                onRemove={handleRemove}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
