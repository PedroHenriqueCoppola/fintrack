<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('monthly_plan_items', function (Blueprint $table) {
            $table->decimal('carryover', 15, 2)->default(0)->after('amount');
        });

        DB::statement('alter table monthly_plan_items add constraint monthly_plan_items_carryover_non_negative check (carryover >= 0)');
    }

    public function down(): void
    {
        DB::statement('alter table monthly_plan_items drop constraint if exists monthly_plan_items_carryover_non_negative');

        Schema::table('monthly_plan_items', function (Blueprint $table) {
            $table->dropColumn('carryover');
        });
    }
};
