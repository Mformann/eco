import { Check } from 'lucide-react';

export default function StepIndicator({ steps, currentStep, onStepClick }) {
  return (
    <div className="flex items-center w-full">
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isCurrent = index === currentStep;
        const isClickable = index < currentStep;

        return (
          <div key={index} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick && onStepClick(index)}
                className={`
                  flex items-center justify-center w-10 h-10 rounded-full font-semibold text-sm transition-all duration-200
                  ${isCompleted ? 'bg-green-500 text-white cursor-pointer hover:bg-green-600' : ''}
                  ${isCurrent ? 'bg-brand-orange text-white ring-4 ring-orange-200' : ''}
                  ${!isCompleted && !isCurrent ? 'bg-gray-200 text-gray-500 cursor-not-allowed' : ''}
                `}
              >
                {isCompleted ? <Check className="h-5 w-5" /> : <span>{index + 1}</span>}
              </button>
              <span
                className={`mt-1.5 text-xs font-medium text-center whitespace-nowrap
                  ${isCurrent ? 'text-brand-orange' : ''}
                  ${isCompleted ? 'text-green-600' : ''}
                  ${!isCompleted && !isCurrent ? 'text-gray-400' : ''}
                `}
              >
                {step}
              </span>
            </div>
            {index < steps.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-2 mb-5 transition-all duration-300 ${isCompleted ? 'bg-green-400' : 'bg-gray-200'}`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
