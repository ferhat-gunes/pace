import { m, useReducedMotion } from 'motion/react';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

interface AnimatedNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  className = '',
}: AnimatedNumberProps) {
  const shouldReduce = useReducedMotion();
  const rounded = Math.max(0, Math.round(value));
  const chars = String(rounded).split('');

  if (shouldReduce) {
    return (
      <span className={`font-mono-num ${className}`}>
        {prefix}
        {rounded}
        {suffix}
      </span>
    );
  }

  return (
    <span className={`font-mono-num inline-flex items-baseline ${className}`}>
      <span className="sr-only">
        {prefix}
        {rounded}
        {suffix}
      </span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {prefix && <span>{prefix}</span>}
        {chars.map((char, idx) => {
          const digit = Number(char);
          const posFromRight = chars.length - idx;
          return (
            <span
              key={`d-${posFromRight}`}
              className="relative inline-block h-[1.15em] overflow-hidden leading-[1.15em]"
            >
              <m.span
                initial={false}
                animate={{ y: `-${digit * 10}%` }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="flex flex-col"
              >
                {DIGITS.map((d) => (
                  <span key={d} className="block h-[1.15em] leading-[1.15em]">
                    {d}
                  </span>
                ))}
              </m.span>
            </span>
          );
        })}
        {suffix && <span>{suffix}</span>}
      </span>
    </span>
  );
}
