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
  const rounded = Math.max(0, Math.round(value));

  return (
    <span className={`font-mono-num inline-flex items-baseline ${className}`}>
      {prefix}
      {rounded}
      {suffix}
    </span>
  );
}
