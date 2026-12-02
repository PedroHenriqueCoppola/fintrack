<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('card_invoice_dates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->index()->constrained()->restrictOnDelete();
            $table->foreignId('card_id')->constrained()->cascadeOnDelete();
            $table->date('invoice_month');
            $table->date('closing_date')->nullable();
            $table->date('due_date')->nullable();
            $table->timestamps();

            $table->unique(['card_id', 'invoice_month']);
        });

        DB::statement('alter table card_invoice_dates add constraint card_invoice_dates_invoice_month_check check (extract(day from invoice_month) = 1)');
        DB::statement('alter table card_invoice_dates add constraint card_invoice_dates_not_empty_check check (closing_date is not null or due_date is not null)');
        DB::statement('alter table card_invoice_dates add constraint card_invoice_dates_due_after_closing_check check (closing_date is null or due_date is null or due_date > closing_date)');
    }

    public function down(): void
    {
        Schema::dropIfExists('card_invoice_dates');
    }
};
