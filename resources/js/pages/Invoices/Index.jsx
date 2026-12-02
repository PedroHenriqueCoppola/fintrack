import { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { CreditCard } from 'lucide-react';
import Button from '../../components/Button/Button';
import Card from '../../components/Card/Card';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import DatePicker from '../../components/DatePicker/DatePicker';
import EmptyState from '../../components/EmptyState/EmptyState';
import Modal from '../../components/Modal/Modal';
import MonthNav from '../../components/MonthNav/MonthNav';
import PageHeader from '../../components/PageHeader/PageHeader';
import TransactionModal from '../../components/TransactionModal/TransactionModal';
import AppLayout from '../../layouts/AppLayout/AppLayout';
import { useFieldSetter } from '../../lib/fields';
import { formatDate, formatPlainMoney, isoFromDate, parseBrDate, useToday } from '../../lib/format';
import ReferenceSeal from '../../components/ReferenceSeal/ReferenceSeal';
import CatalogIcon from '../Manage/icons';
import './Index.css';

function shortDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));

    return match ? `${match[3]}/${match[2]}` : '';
}

function situationTone(situation) {
    if (situation === 'paid') {
        return 'ok';
    }

    if (situation === 'closed') {
        return 'default';
    }

    return 'neutral';
}

function Chip({ tone = 'default', children }) {
    return <span className={`invoice-chip invoice-chip--${tone}`}>{children}</span>;
}

function InvoiceRow({ transaction, label, tone, onEdit }) {
    function open() {
        onEdit(transaction);
    }

    return (
        <tr
            className="invoice-row"
            tabIndex={0}
            aria-label={`Editar ${transaction.display_name || transaction.description}`}
            onClick={open}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    open();
                }
            }}
        >
            <td>{shortDate(transaction.date)}</td>
            <td>
                <span className="invoice-desc">
                    <span
                        className={transaction.category?.color ? 'invoice-tile' : 'invoice-tile invoice-tile--plain'}
                        style={transaction.category?.color ? { '--item-color': transaction.category.color } : undefined}
                        aria-hidden="true"
                    >
                        <CatalogIcon name={transaction.category?.icon} />
                    </span>
                    <span className="invoice-desc__name">{transaction.display_name || transaction.description}</span>
                    <ReferenceSeal label={transaction.competence_label} />
                </span>
            </td>
            <td>{transaction.category?.name}</td>
            <td><Chip tone={tone}>{label}</Chip></td>
            <td className="invoice-money">{formatPlainMoney(transaction.amount)}</td>
        </tr>
    );
}

function PayModal({ cardId, invoice, onClose }) {
    const today = useToday();
    const form = useForm({
        card_id: cardId,
        closing_month: `${invoice.key}-01`,
        paid_on: formatDate(today),
    });
    const setField = useFieldSetter(form);

    function submit(event) {
        event.preventDefault();
        const parsed = parseBrDate(form.data.paid_on);

        form.transform((data) => ({
            ...data,
            paid_on: parsed ? isoFromDate(parsed) : data.paid_on,
        }));
        form.post('/invoices/pay', {
            preserveScroll: true,
            onSuccess: () => onClose(),
        });
    }

    return (
        <Modal
            open
            title="Marcar como paga"
            onClose={onClose}
            footer={(
                <>
                    <Button variant="secondary" onClick={onClose} disabled={form.processing}>Cancelar</Button>
                    <Button type="submit" form="invoice-pay-form" disabled={form.processing}>
                        {form.processing ? 'Salvando…' : 'Marcar como paga'}
                    </Button>
                </>
            )}
        >
            <form id="invoice-pay-form" className="invoice-pay-form" noValidate onSubmit={submit}>
                <p className="invoice-pay-form__lead">
                    Informe a data do pagamento. As transações desta fatura não mudam.
                </p>
                <DatePicker
                    label="Data do pagamento"
                    value={form.data.paid_on}
                    min={invoice.closing_date}
                    max={today}
                    error={form.errors.paid_on}
                    onChange={(value) => setField('paid_on', value)}
                />
                {form.errors.closing_month ? (
                    <p className="form-field__error" role="alert">{form.errors.closing_month}</p>
                ) : null}
            </form>
        </Modal>
    );
}

function DatesModal({ cardId, invoice, onClose }) {
    const dates = invoice.dates;
    const form = useForm({
        card_id: cardId,
        closing_month: `${invoice.key}-01`,
        closing_date: formatDate(dates.closing),
        due_date: formatDate(dates.due),
    });
    const setField = useFieldSetter(form);
    const rule = dates.rule_due
        ? `Pela regra do cartão, fecha em ${shortDate(dates.rule_closing)} e vence em ${shortDate(dates.rule_due)}.`
        : `Pela regra do cartão, fecha em ${shortDate(dates.rule_closing)}.`;

    function toIso(value) {
        const parsed = parseBrDate(value);

        return parsed ? isoFromDate(parsed) : value;
    }

    function submit(event) {
        event.preventDefault();
        form.transform((data) => ({
            ...data,
            closing_date: toIso(data.closing_date),
            due_date: data.due_date ? toIso(data.due_date) : null,
        }));
        form.put('/invoices/dates', {
            preserveScroll: true,
            onSuccess: () => onClose(),
        });
    }

    return (
        <Modal
            open
            title={`Ajustar datas da ${invoice.title.charAt(0).toLowerCase()}${invoice.title.slice(1)}`}
            onClose={onClose}
            footer={(
                <>
                    <Button variant="secondary" onClick={onClose} disabled={form.processing}>Cancelar</Button>
                    <Button type="submit" form="invoice-dates-form" disabled={form.processing}>
                        {form.processing ? 'Salvando…' : 'Salvar'}
                    </Button>
                </>
            )}
        >
            <form id="invoice-dates-form" className="invoice-pay-form" noValidate onSubmit={submit}>
                <p className="invoice-pay-form__lead">
                    {rule} Corrija só o que o banco mudou nesta fatura. Mudar o fechamento pode levar compras para a fatura vizinha.
                </p>
                <DatePicker
                    label="Data do fechamento"
                    value={form.data.closing_date}
                    min={dates.closing_min}
                    max={dates.closing_max}
                    error={form.errors.closing_date}
                    onChange={(value) => setField('closing_date', value)}
                />
                <DatePicker
                    label={dates.rule_due ? 'Data do vencimento' : 'Data do vencimento (opcional)'}
                    value={form.data.due_date}
                    error={form.errors.due_date}
                    onChange={(value) => setField('due_date', value)}
                />
                {form.errors.closing_month ? (
                    <p className="form-field__error" role="alert">{form.errors.closing_month}</p>
                ) : null}
            </form>
        </Modal>
    );
}

export default function Index({
    cards = [],
    selectedId = null,
    invoice = null,
    history = [],
    options,
}) {
    const pageErrors = usePage().props.errors ?? {};
    const [editing, setEditing] = useState(null);
    const [paying, setPaying] = useState(false);
    const [confirmUnpay, setConfirmUnpay] = useState(false);
    const [unpaying, setUnpaying] = useState(false);
    const [adjusting, setAdjusting] = useState(false);
    const [confirmReset, setConfirmReset] = useState(false);
    const [resetting, setResetting] = useState(false);
    const hasLines = (invoice?.groups ?? []).some((group) => (group.transactions ?? []).length > 0);

    function openInvoice(key) {
        if (!key || !selectedId) {
            return;
        }

        router.get('/invoices', { card: selectedId, invoice: key }, { preserveScroll: true });
    }

    function unpay() {
        if (!invoice || !selectedId) {
            return;
        }

        setUnpaying(true);
        router.delete('/invoices/pay', {
            data: {
                card_id: selectedId,
                closing_month: `${invoice.key}-01`,
            },
            preserveScroll: true,
            onSuccess: () => setConfirmUnpay(false),
            onFinish: () => setUnpaying(false),
        });
    }

    function resetDates() {
        if (!invoice || !selectedId) {
            return;
        }

        setResetting(true);
        router.delete('/invoices/dates', {
            data: {
                card_id: selectedId,
                closing_month: `${invoice.key}-01`,
            },
            preserveScroll: true,
            onFinish: () => {
                setResetting(false);
                setConfirmReset(false);
            },
        });
    }

    return (
        <>
            <Head title="Faturas" />
            <div className="page invoices-page">
                <PageHeader
                    title="Faturas"
                    subtitle="Acompanhe o que cada cartão vai fechar e pagar."
                />
                {cards.length === 0 ? (
                    <Card>
                        <EmptyState
                            icon={CreditCard}
                            message="Cadastre um cartão em Gerenciar."
                            shortcutLabel="Gerenciar"
                            shortcutHref="/manage"
                        />
                    </Card>
                ) : (
                    <>
                        <div className="invoice-pills" role="group" aria-label="Cartões">
                            {cards.map((card) => {
                                const selected = card.id === selectedId;

                                return (
                                    <button
                                        key={card.id}
                                        type="button"
                                        className={selected ? 'invoice-pill invoice-pill--on' : 'invoice-pill'}
                                        aria-pressed={selected}
                                        onClick={() => router.get('/invoices', { card: card.id })}
                                    >
                                        <span
                                            className="invoice-pill__dot"
                                            style={card.color ? { '--item-color': card.color } : undefined}
                                            aria-hidden="true"
                                        />
                                        <span className="invoice-pill__text">
                                            <span className="invoice-pill__name">{card.name}</span>
                                            {card.bank_name ? (
                                                <span className="invoice-pill__bank">{card.bank_name}</span>
                                            ) : null}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        {invoice ? (
                            <div className="invoice-layout">
                                <Card>
                                    <div className="invoice-head">
                                        <div className="invoice-head__title">
                                            <h2>{invoice.title}</h2>
                                            <Chip tone={situationTone(invoice.situation)}>{invoice.situation_label}</Chip>
                                        </div>
                                        <MonthNav
                                            label={invoice.nav_label}
                                            previous={invoice.previous_key}
                                            next={invoice.next_key}
                                            onPrevious={() => openInvoice(invoice.previous_key)}
                                            onNext={() => openInvoice(invoice.next_key)}
                                            previousLabel="Fatura anterior"
                                            nextLabel="Próxima fatura"
                                        />
                                    </div>
                                    <div className="invoice-cycle-row">
                                        <div className="invoice-cycle-row__text">
                                            <p className="invoice-cycle">{invoice.cycle_label}</p>
                                            {invoice.dates?.adjusted ? (
                                                <p className="invoice-cycle invoice-cycle--note">
                                                    <Chip tone="neutral">Datas ajustadas</Chip>
                                                    <span>{invoice.dates.rule_note}</span>
                                                </p>
                                            ) : null}
                                            {invoice.dates && !invoice.dates.adjustable ? (
                                                <p className="invoice-cycle invoice-cycle--note">Desmarque o pagamento para ajustar as datas.</p>
                                            ) : null}
                                        </div>
                                        {invoice.dates?.adjustable ? (
                                            <div className="invoice-cycle-row__actions">
                                                {invoice.dates.adjusted ? (
                                                    <Button variant="quiet" onClick={() => setConfirmReset(true)}>Voltar à regra</Button>
                                                ) : null}
                                                <Button variant="secondary" onClick={() => setAdjusting(true)}>Ajustar datas</Button>
                                            </div>
                                        ) : null}
                                    </div>
                                    {pageErrors.closing_month && !paying && !adjusting ? (
                                        <p className="form-field__error invoice-cycle-error" role="alert">{pageErrors.closing_month}</p>
                                    ) : null}
                                    {hasLines ? (
                                        <div className="invoice-table-wrap" tabIndex={0} role="region" aria-label="Lançamentos da fatura">
                                            <table className="invoice-table">
                                                <thead>
                                                    <tr>
                                                        <th>Data</th>
                                                        <th>Descrição</th>
                                                        <th>Categoria</th>
                                                        <th>Situação</th>
                                                        <th className="invoice-money">Valor</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {invoice.groups.map((group) => (
                                                        <Group
                                                            key={group.key}
                                                            group={group}
                                                            onEdit={setEditing}
                                                        />
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <EmptyState message="Nenhuma compra neste ciclo." />
                                    )}
                                </Card>
                                <div className="invoice-side">
                                    <Card className="card--highlight">
                                        <h2 className="invoice-total__label">Lançado até agora</h2>
                                        <p className="invoice-total__value">{formatPlainMoney(invoice.posted)}</p>
                                        <p className="invoice-total__label">Previsto</p>
                                        <p className="invoice-total__amount invoice-total__amount--muted">{formatPlainMoney(invoice.forecast)}</p>
                                        <p className="invoice-total__label">Total estimado</p>
                                        <p className="invoice-total__amount">{formatPlainMoney(invoice.estimated)}</p>
                                        {invoice.closes_in_label ? (
                                            <p className="invoice-total__note">{invoice.closes_in_label}</p>
                                        ) : null}
                                        {invoice.situation === 'paid' ? (
                                            <button type="button" className="invoice-unpay" onClick={() => setConfirmUnpay(true)}>
                                                Desmarcar
                                            </button>
                                        ) : (
                                            <Button
                                                variant={invoice.situation === 'closed' ? 'primary' : 'secondary'}
                                                className="invoice-pay"
                                                disabled={invoice.situation !== 'closed'}
                                                onClick={() => setPaying(true)}
                                            >
                                                Marcar como paga
                                            </Button>
                                        )}
                                        {invoice.situation === 'open' ? (
                                            <p className="invoice-total__note invoice-total__note--center">Disponível depois do fechamento</p>
                                        ) : null}
                                    </Card>
                                    <Card>
                                        <h2 className="invoice-history__title">Faturas anteriores</h2>
                                        {history.length === 0 ? (
                                            <p className="invoice-total__note">Nenhuma fatura anterior.</p>
                                        ) : (
                                            <div className="invoice-history">
                                                {history.map((item) => (
                                                    <Link
                                                        key={item.key}
                                                        href={`/invoices?card=${selectedId}&invoice=${item.key}`}
                                                        className="invoice-history__item"
                                                    >
                                                        <span className="invoice-history__copy">
                                                            <span className="invoice-history__name">{item.label}</span>
                                                            <Chip tone={situationTone(item.situation)}>{item.situation_label}</Chip>
                                                        </span>
                                                        <span className="invoice-money">{formatPlainMoney(item.total)}</span>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </Card>
                                </div>
                            </div>
                        ) : null}
                    </>
                )}
            </div>
            {editing ? (
                <TransactionModal
                    key={editing.id}
                    mode="edit"
                    transaction={editing}
                    options={options}
                    onClose={() => setEditing(null)}
                />
            ) : null}
            {paying && invoice ? (
                <PayModal cardId={selectedId} invoice={invoice} onClose={() => setPaying(false)} />
            ) : null}
            {adjusting && invoice?.dates ? (
                <DatesModal cardId={selectedId} invoice={invoice} onClose={() => setAdjusting(false)} />
            ) : null}
            <ConfirmDialog
                open={confirmReset}
                title="Voltar à regra?"
                message={invoice?.dates ? `${invoice.title} volta às datas da regra do cartão (${invoice.dates.rule_note?.replace('Pela regra: ', '') ?? ''}). As compras podem mudar de fatura.` : ''}
                confirmLabel="Voltar à regra"
                busyLabel="Voltando…"
                busy={resetting}
                onCancel={() => setConfirmReset(false)}
                onConfirm={resetDates}
            />
            <ConfirmDialog
                open={confirmUnpay}
                title="Desmarcar pagamento?"
                message={invoice ? `${invoice.title} deixa de constar como paga. As transações não mudam.` : ''}
                confirmLabel="Desmarcar"
                busyLabel="Desmarcando…"
                busy={unpaying}
                onCancel={() => setConfirmUnpay(false)}
                onConfirm={unpay}
            />
        </>
    );
}

function Group({ group, onEdit }) {
    const tone = group.key === 'posted' ? 'ok' : 'neutral';

    return (
        <>
            <tr className={group.key === 'forecast' ? 'invoice-group invoice-group--muted' : 'invoice-group'}>
                <th colSpan={4} scope="colgroup">{group.label}</th>
                <th className="invoice-money" scope="col">{formatPlainMoney(group.total)}</th>
            </tr>
            {group.transactions.map((transaction) => (
                <InvoiceRow
                    key={transaction.id}
                    transaction={transaction}
                    label={group.label}
                    tone={tone}
                    onEdit={onEdit}
                />
            ))}
        </>
    );
}

Index.layout = (page) => <AppLayout>{page}</AppLayout>;
