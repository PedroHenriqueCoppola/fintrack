import { useEffect, useId, useRef, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { Tags } from 'lucide-react';
import Button from '../../components/Button/Button';
import Card from '../../components/Card/Card';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import EmptyState from '../../components/EmptyState/EmptyState';
import FormField from '../../components/FormField/FormField';
import MoneyInput from '../../components/MoneyInput/MoneyInput';
import UsageBar from '../../components/UsageBar/UsageBar';
import { formatNeutralMoney, formatPlainMoney } from '../../lib/format';
import { useFieldSetter } from '../../lib/fields';
import CatalogIcon from '../Manage/icons';
import { moneyPayload } from './fields';

function plain(value) {
    const negative = String(value ?? '').trim().startsWith('-');
    const text = formatPlainMoney(value);

    return negative ? `−${text}` : text;
}

function isZero(value) {
    return String(value ?? '').replace(/[0.]/g, '') === '';
}

function sameMoney(left, right) {
    const pad = (value) => {
        const [whole, fraction = ''] = String(value).split('.');

        return `${whole}.${fraction.padEnd(2, '0').slice(0, 2)}`;
    };

    return pad(left) === pad(right);
}

function CategoryName({ row }) {
    return (
        <div className="plan-cat">
            <span
                className={row.color ? 'plan-tile' : 'plan-tile plan-tile--plain'}
                style={row.color ? { '--item-color': row.color } : undefined}
                aria-hidden="true"
            >
                <CatalogIcon name={row.icon} />
            </span>
            <span className="plan-cat__name" title={row.name}>
                {row.name}
                {row.archived ? ' (arquivado)' : ''}
            </span>
        </div>
    );
}

function AmountField({ label, value, error, onChange, onBlur, onFocus }) {
    const id = useId();
    const errorId = error ? `${id}-error` : undefined;

    return (
        <div className={error ? 'form-field form-field--error' : 'form-field'}>
            <label className="visually-hidden" htmlFor={id}>{label}</label>
            <div className="form-field__control">
                <MoneyInput
                    id={id}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={errorId}
                    value={value}
                    onChange={onChange}
                    onFocus={onFocus}
                    onBlur={onBlur}
                />
            </div>
            {error ? <p className="form-field__error" id={errorId} role="alert">{error}</p> : null}
        </div>
    );
}

function StackValue({ children, note = '' }) {
    return (
        <span className="plan-stack">
            <span className="plan-stack__value">{children}</span>
            <span className={note ? 'plan-stack__note plan-stack__note--over' : 'plan-stack__note'}>{note}</span>
        </span>
    );
}

function MoneyText({ value, tone = 'text' }) {
    const negative = String(value ?? '').trim().startsWith('-');
    const className = negative ? 'plan-negative' : (tone === 'positive' ? 'plan-positive' : undefined);

    return <span className={className}>{plain(value)}</span>;
}

function storedMoney(value) {
    if (value == null || value === '') {
        return '';
    }

    return String(value);
}

function buildForm(plan) {
    const rows = [...plan.spending, ...plan.reserves];

    return {
        expected_income: storedMoney(plan.expected_income),
        amounts: Object.fromEntries(rows.map((row) => [row.category_id, storedMoney(row.planned)])),
        carryovers: Object.fromEntries(plan.spending.map((row) => [row.category_id, storedMoney(row.carryover)])),
    };
}

function CarryoverHint({ row, value, source, onBring }) {
    const suggestion = row.suggested_carryover;

    if (suggestion == null || !source?.name) {
        return <span className="plan-carry-hint" />;
    }

    const amount = formatPlainMoney(suggestion);
    const untilToday = source.in_progress ? ' até hoje' : '';

    if (isZero(value)) {
        const full = `Trazer ${amount} que restaram em ${source.name}${untilToday} para ${row.name}`;

        return (
            <span className="plan-carry-hint">
                <button
                    type="button"
                    className="plan-bring"
                    onClick={onBring}
                    title={full}
                    aria-label={full}
                >
                    {`Trazer ${amount}`}
                </button>
            </span>
        );
    }

    if (sameMoney(moneyPayload(value, '0'), suggestion)) {
        return <span className="plan-carry-hint" />;
    }

    const full = `Resta de ${source.name}${untilToday}: ${amount}`;

    return (
        <span className="plan-carry-hint plan-carry-hint--text" title={full}>
            <span aria-hidden="true">{`Sobrou ${amount}`}</span>
            <span className="visually-hidden">{full}</span>
        </span>
    );
}

export default function PlanMonth({ month, plan, navigation }) {
    const rows = [...plan.spending, ...plan.reserves];
    const signature = `${plan.expected_income}|${rows.map((row) => `${row.category_id}:${row.planned}:${row.carryover ?? ''}`).join('|')}`;
    const seen = useRef(signature);
    const form = useForm(buildForm(plan));
    const dataRef = useRef(form.data);
    const snapshotRef = useRef(null);
    const focusedRef = useRef(null);
    const requestRef = useRef(0);
    const skipRef = useRef(false);
    dataRef.current = form.data;
    const setField = useFieldSetter(form);
    const [notice, setNotice] = useState('');
    const [confirmCopy, setConfirmCopy] = useState(false);
    const [copying, setCopying] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [reopening, setReopening] = useState(false);
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        if (seen.current === signature) {
            return;
        }

        seen.current = signature;

        if (skipRef.current) {
            skipRef.current = false;
            return;
        }

        const snapshot = snapshotRef.current;
        const current = dataRef.current;
        const next = buildForm(plan);

        if (snapshot) {
            const incomeEdited = focusedRef.current === 'income' || current.expected_income !== snapshot.income;

            if (incomeEdited) {
                next.expected_income = current.expected_income;
            }

            Object.keys(next.amounts).forEach((id) => {
                const edited = focusedRef.current === `amount:${id}`
                    || current.amounts?.[id] !== snapshot.amounts?.[id];

                if (edited) {
                    next.amounts[id] = current.amounts?.[id] ?? '';
                }
            });

            Object.keys(next.carryovers).forEach((id) => {
                const edited = focusedRef.current === `carryover:${id}`
                    || current.carryovers?.[id] !== snapshot.carryovers?.[id];

                if (edited) {
                    next.carryovers[id] = current.carryovers?.[id] ?? '';
                }
            });
        }

        form.setData(next);
        form.clearErrors();
    }, [signature]);

    function save(next) {
        const id = requestRef.current + 1;
        requestRef.current = id;
        snapshotRef.current = {
            id,
            income: next.expected_income,
            amounts: { ...next.amounts },
            carryovers: { ...next.carryovers },
        };

        const payload = {
            expected_income: moneyPayload(next.expected_income, '0'),
            items: rows.map((row) => {
                const item = {
                    category_id: row.category_id,
                    amount: moneyPayload(next.amounts[row.category_id], '0'),
                };

                if (row.nature === 'spending') {
                    item.carryover = moneyPayload(next.carryovers[row.category_id], '0');
                }

                return item;
            }),
        };

        form.transform(() => payload);
        form.put(`/planning/${month}`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                if (id !== requestRef.current) {
                    skipRef.current = true;
                    return;
                }

                setNotice('Salvo');
            },
            onError: () => {
                if (id === requestRef.current) {
                    setNotice('');
                }
            },
        });
    }

    function blurIncome() {
        const next = moneyPayload(form.data.expected_income, '0');
        const saved = moneyPayload(plan.expected_income, '0');

        if (sameMoney(next, saved)) {
            return;
        }

        save(form.data);
    }

    function blurAmount(categoryId) {
        const row = rows.find((item) => item.category_id === categoryId);
        const next = moneyPayload(form.data.amounts[categoryId], '0');
        const saved = moneyPayload(row?.planned, '0');

        if (sameMoney(next, saved)) {
            return;
        }

        save(form.data);
    }

    function blurCarryover(categoryId) {
        const row = plan.spending.find((item) => item.category_id === categoryId);
        const next = moneyPayload(form.data.carryovers[categoryId], '0');
        const saved = moneyPayload(row?.carryover, '0');

        if (sameMoney(next, saved)) {
            return;
        }

        save(form.data);
    }

    function bringCarryovers(categoryIds) {
        const carryovers = { ...form.data.carryovers };

        categoryIds.forEach((categoryId) => {
            const row = plan.spending.find((item) => item.category_id === categoryId);
            carryovers[categoryId] = storedMoney(row?.suggested_carryover);
        });

        const next = { ...form.data, carryovers };
        setNotice('');
        form.setData(next);
        form.clearErrors(...categoryIds.map((categoryId) => {
            const index = rows.findIndex((item) => item.category_id === categoryId);

            return `items.${index}.carryover`;
        }));
        save(next);
    }

    function runCopy() {
        setCopying(true);
        router.post(`/planning/${month}/copy`, {}, {
            preserveScroll: true,
            onFinish: () => {
                setCopying(false);
                setConfirmCopy(false);
            },
        });
    }

    function askCopy() {
        if (plan.has_values) {
            setConfirmCopy(true);
            return;
        }

        runCopy();
    }

    if (rows.length === 0) {
        return (
            <Card className="card--fit">
                <EmptyState
                    icon={Tags}
                    message="Cadastre uma categoria de despesa para planejar o mês."
                    shortcutLabel="Ir para Gerenciar"
                    shortcutHref="/manage"
                />
            </Card>
        );
    }

    const summary = plan.summary;
    const confirmed = plan.status === 'confirmed';
    const source = plan.carryover_source;
    const bringable = plan.spending
        .filter((row) => row.suggested_carryover != null && isZero(form.data.carryovers[row.category_id]))
        .map((row) => row.category_id);

    return (
        <>
            <div className="plan-frame">
                <div className="plan-layout">
                    <Card>
                        <div className="plan-toolbar">
                            <div className="plan-toolbar__income">
                                <div className="plan-income">
                                    <FormField label="Renda esperada" error={form.errors.expected_income}>
                                        <MoneyInput
                                            value={form.data.expected_income}
                                            onFocus={() => {
                                                focusedRef.current = 'income';
                                            }}
                                            onChange={(value) => {
                                                setNotice('');
                                                setField('expected_income', value);
                                            }}
                                            onBlur={blurIncome}
                                        />
                                    </FormField>
                                </div>
                                {navigation.is_future ? (
                                    <span className="plan-chip">{confirmed ? 'Confirmado' : 'Rascunho'}</span>
                                ) : null}
                            </div>
                            <div className="plan-toolbar__actions">
                                <p className="plan-save" role="status">
                                    {form.processing ? 'Salvando…' : notice}
                                </p>
                                {bringable.length > 0 && source?.name ? (
                                    <Button
                                        variant="secondary"
                                        onClick={() => bringCarryovers(bringable)}
                                    >
                                        {`Trazer sobras de ${source.name}${source.in_progress ? ' até hoje' : ''}`}
                                    </Button>
                                ) : null}
                                {plan.previous_plan_label ? (
                                    <Button
                                        variant={plan.has_values ? 'secondary' : 'primary'}
                                        onClick={askCopy}
                                        disabled={copying}
                                    >
                                        {`Copiar de ${plan.previous_plan_label}`}
                                    </Button>
                                ) : null}
                            </div>
                        </div>
                        <div
                            className={scrolled ? 'plan-table-wrap is-scrolled' : 'plan-table-wrap'}
                            tabIndex={0}
                            role="region"
                            aria-label="Categorias de gasto"
                            onScroll={(event) => setScrolled(event.currentTarget.scrollLeft > 0)}
                        >
                            <table className="plan-table plan-table--spending">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th>Valor do mês</th>
                                        <th title="Sobra do mês anterior">Sobra anterior</th>
                                        <th className="is-right">
                                            <span className="plan-head-pair">
                                                <span title="Gasto no mês">Gasto</span>
                                                <span title="Fixos, parcelas e pendentes lançados à mão">Comprometido</span>
                                            </span>
                                        </th>
                                        <th className="is-right">Usado</th>
                                        <th className="is-right">Resta</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {plan.spending.map((row) => {
                                        const index = rows.findIndex((item) => item.category_id === row.category_id);
                                        const error = form.errors[`items.${index}.amount`] || form.errors[`items.${index}.category_id`];
                                        const carryoverValue = form.data.carryovers[row.category_id] ?? '';

                                        return (
                                            <tr key={row.category_id}>
                                                <td><CategoryName row={row} /></td>
                                                <td className="plan-table__amount">
                                                    <AmountField
                                                        label={`Valor do mês de ${row.name}`}
                                                        value={form.data.amounts[row.category_id] ?? ''}
                                                        error={error}
                                                        onFocus={() => {
                                                            focusedRef.current = `amount:${row.category_id}`;
                                                        }}
                                                        onChange={(value) => {
                                                            setNotice('');
                                                            setField((data) => ({
                                                                ...data,
                                                                amounts: {
                                                                    ...data.amounts,
                                                                    [row.category_id]: value,
                                                                },
                                                            }), `items.${index}.amount`, `items.${index}.category_id`);
                                                        }}
                                                        onBlur={() => blurAmount(row.category_id)}
                                                    />
                                                    <span className="plan-carry-hint" aria-hidden="true" />
                                                </td>
                                                <td className="plan-table__amount">
                                                    <AmountField
                                                        label={`Sobra do mês anterior de ${row.name}`}
                                                        value={carryoverValue}
                                                        error={form.errors[`items.${index}.carryover`]}
                                                        onFocus={() => {
                                                            focusedRef.current = `carryover:${row.category_id}`;
                                                        }}
                                                        onChange={(value) => {
                                                            setNotice('');
                                                            setField((data) => ({
                                                                ...data,
                                                                carryovers: {
                                                                    ...data.carryovers,
                                                                    [row.category_id]: value,
                                                                },
                                                            }), `items.${index}.carryover`);
                                                        }}
                                                        onBlur={() => blurCarryover(row.category_id)}
                                                    />
                                                    <CarryoverHint
                                                        row={row}
                                                        value={carryoverValue}
                                                        source={source}
                                                        onBring={() => bringCarryovers([row.category_id])}
                                                    />
                                                </td>
                                                <td className="is-right">
                                                    <StackValue note={row.committed_over ? 'Passa do valor do mês' : ''}>
                                                        <span className="plan-pair">
                                                            <span>
                                                                <span className="visually-hidden">Gasto no mês: </span>
                                                                <MoneyText value={row.spent} />
                                                            </span>
                                                            <span className="plan-pair__sub">
                                                                <span className="visually-hidden">Comprometido: </span>
                                                                <MoneyText value={row.committed} />
                                                            </span>
                                                        </span>
                                                    </StackValue>
                                                </td>
                                                <td className="is-right">
                                                    {isZero(row.available) ? (
                                                        <StackValue>
                                                            <span className="plan-muted">—</span>
                                                        </StackValue>
                                                    ) : (
                                                        <UsageBar
                                                            percent={row.used_percent}
                                                            over={row.over}
                                                            nearLimit={row.near_limit}
                                                        />
                                                    )}
                                                </td>
                                                <td className="is-right">
                                                    <span className="plan-line"><MoneyText value={row.remaining} /></span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {plan.reserves.length > 0 ? (
                            <>
                                <h2 className="plan-section">Reservas (quanto vou guardar no mês)</h2>
                                <div className="plan-table-wrap" tabIndex={0} role="region" aria-label="Reservas">
                                <table className="plan-table">
                                    <tbody>
                                        {plan.reserves.map((row) => {
                                            const index = rows.findIndex((item) => item.category_id === row.category_id);
                                            const error = form.errors[`items.${index}.amount`] || form.errors[`items.${index}.category_id`];

                                            return (
                                                <tr key={row.category_id}>
                                                    <td><CategoryName row={row} /></td>
                                                    <td className="plan-table__amount">
                                                        <AmountField
                                                            label={`Valor do mês de ${row.name}`}
                                                            value={form.data.amounts[row.category_id] ?? ''}
                                                            error={error}
                                                            onFocus={() => {
                                                                focusedRef.current = `amount:${row.category_id}`;
                                                            }}
                                                            onChange={(value) => {
                                                                setNotice('');
                                                                setField((data) => ({
                                                                    ...data,
                                                                    amounts: {
                                                                        ...data.amounts,
                                                                        [row.category_id]: value,
                                                                    },
                                                                }), `items.${index}.amount`, `items.${index}.category_id`);
                                                            }}
                                                            onBlur={() => blurAmount(row.category_id)}
                                                        />
                                                    </td>
                                                    <td className="plan-saved" colSpan={5}>
                                                        {`Guardado: ${formatNeutralMoney(row.saved ?? '0.00')}`}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                </div>
                            </>
                        ) : null}
                    </Card>
                    <Card title="Visão final" className="card--highlight plan-vision">
                        <div className="plan-vision__item">
                            <h3 className="plan-kicker">Renda esperada</h3>
                            <p className="plan-figure"><MoneyText value={summary.expected_income} /></p>
                        </div>
                        <div className="plan-vision__item">
                            <h3 className="plan-kicker">Total planejado</h3>
                            <p className="plan-figure"><MoneyText value={summary.total_planned} /></p>
                        </div>
                        <div className="plan-vision__item">
                            <h3 className="plan-kicker">Sobra a alocar</h3>
                            <p className="plan-allocate">
                                <MoneyText
                                    value={summary.to_allocate}
                                    tone={String(summary.to_allocate).startsWith('-') ? 'text' : 'positive'}
                                />
                            </p>
                            {String(summary.to_allocate).startsWith('-') ? (
                                <p className="plan-alert">Você planejou mais que a renda esperada</p>
                            ) : null}
                            {!isZero(summary.carryover_total) ? (
                                <p className="plan-carried">{`Sobras trazidas: ${plain(summary.carryover_total)}`}</p>
                            ) : null}
                        </div>
                        <div className="plan-vision__ring">
                            <svg className="plan-donut" viewBox="0 0 120 120" role="img" aria-label="Distribuição do planejado">
                                <circle cx="60" cy="60" r="44" className="plan-donut__track" />
                                <circle
                                    cx="60"
                                    cy="60"
                                    r="44"
                                    className="plan-donut__spend"
                                    strokeDasharray={`${summary.ring.spending} ${summary.ring.circumference}`}
                                />
                                <circle
                                    cx="60"
                                    cy="60"
                                    r="44"
                                    className="plan-donut__reserve"
                                    strokeDasharray={`${summary.ring.reserve} ${summary.ring.circumference}`}
                                    strokeDashoffset={`-${summary.ring.spending}`}
                                />
                            </svg>
                            <div className="plan-vision__notes">
                                <p className="plan-note">
                                    Gastos {plain(summary.spending_planned)} · Reservas {plain(summary.reserve_planned)}
                                </p>
                                <p className="plan-note">
                                    {`Comprometido: ${plain(summary.committed)}, ${summary.committed_over ? 'passa do planejado' : 'dentro do planejado'}`}
                                </p>
                            </div>
                        </div>
                        {navigation.is_future ? (
                            confirmed ? (
                                <div className="plan-confirmed">
                                    <p>Planejamento confirmado</p>
                                    <Button
                                        variant="quiet"
                                        disabled={reopening}
                                        onClick={() => {
                                            setReopening(true);
                                            router.post(`/planning/${month}/reopen`, {}, {
                                                preserveScroll: true,
                                                onFinish: () => setReopening(false),
                                            });
                                        }}
                                    >
                                        {reopening ? 'Voltando…' : 'Voltar para rascunho'}
                                    </Button>
                                </div>
                            ) : (
                                <Button
                                    className="plan-confirm"
                                    disabled={confirming}
                                    onClick={() => {
                                        setConfirming(true);
                                        router.post(`/planning/${month}/confirm`, {}, {
                                            preserveScroll: true,
                                            onFinish: () => setConfirming(false),
                                        });
                                    }}
                                >
                                    {confirming ? 'Confirmando…' : 'Confirmar planejamento'}
                                </Button>
                            )
                        ) : navigation.is_current ? (
                            <p className="plan-auto">Os pendentes deste mês já são gerados automaticamente.</p>
                        ) : null}
                    </Card>
                </div>
            </div>
            <ConfirmDialog
                open={confirmCopy}
                title={plan.previous_plan_label ? `Copiar de ${plan.previous_plan_label}?` : 'Copiar do mês anterior?'}
                message={plan.previous_plan_label
                    ? `A renda esperada e os valores deste mês serão substituídos pelos de ${plan.previous_plan_label}, e as sobras do mês anterior voltam para zero.`
                    : 'A renda esperada e os valores deste mês serão substituídos pelos do mês anterior, e as sobras do mês anterior voltam para zero.'}
                confirmLabel="Copiar"
                busyLabel="Copiando…"
                busy={copying}
                onConfirm={runCopy}
                onCancel={() => setConfirmCopy(false)}
            />
        </>
    );
}
