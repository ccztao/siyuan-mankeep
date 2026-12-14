export interface SelectOptionLike {
    value: string;
    disabled?: boolean;
}

export function firstEnabledIndex(options: SelectOptionLike[]): number {
    return options.findIndex((option) => !option.disabled);
}

export function lastEnabledIndex(options: SelectOptionLike[]): number {
    for (let index = options.length - 1; index >= 0; index -= 1) {
        if (!options[index].disabled) return index;
    }
    return -1;
}

export function nextEnabledIndex(options: SelectOptionLike[], current: number, step: 1 | -1): number {
    if (!options.length) return -1;
    if (!options.some((option) => !option.disabled)) return -1;
    const start = current >= 0 && current < options.length ? current : step > 0 ? -1 : options.length;
    for (let offset = 1; offset <= options.length; offset += 1) {
        const index = (start + step * offset + options.length * 2) % options.length;
        if (!options[index].disabled) return index;
    }
    return -1;
}
